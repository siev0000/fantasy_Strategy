const crypto = require("node:crypto");
const fields = require("../config/v39-gacha-field.json");

const validTeam = team => Array.isArray(team) && team.length >= 1 && team.length <= 6
  && team.every(unit => typeof unit?.id === "string" && unit.id && typeof unit.name === "string"
    && Number.isFinite(unit.hp) && unit.hp > 0 && unit.state !== "死亡")
  && new Set(team.map(unit => unit.id)).size === team.length;

function prepare(room) {
  room.round++;
  room.started = false;
  room.frame = null;
  room.pending = null;
  for (const member of room.members) {
    member.team = null;
    member.confirmed = false;
    member.rematch = false;
    member.draft = null;
    member.seed = crypto.randomInt(1, 0xffffffff);
  }
}

function installGachaDuel(io, generateRoomId) {
  const lobby = io.of("/gacha-duel");
  const rooms = new Map();
  const connected = room => room.members.length === 2 && room.members.every(member => member.socket);
  function publish(room, events = []) {
    for (const [side, member] of room.members.entries()) {
      member.socket?.emit("room", {
        id:room.id, mode:room.mode, field:room.field, round:room.round, side,
        seed:member.seed, draft:room.frame ? null : member.draft,
        members:room.members.map(m => ({name:m.name, online:!!m.socket, confirmed:!!m.confirmed, ready:!!m.team, rematch:m.rematch})),
        started:!!room.started, frame:room.frame, events
      });
    }
  }
  function close(room, reason) {
    clearTimeout(room.expiry);
    rooms.delete(room.id);
    for (const member of room.members) {
      if (!member.socket) continue;
      member.socket.data.room = null;
      member.socket.emit("closed", reason);
    }
  }
  function resolve(room, command) {
    const revision = room.frame?.revision ?? 0;
    const ticket = crypto.randomUUID();
    room.pending = ticket;
    const input = room.frame ? {frame:room.frame, command} : {teams:room.members.map(m=>m.team), field:room.field};
    room.members[0].socket.timeout(15000).emit("resolve", input, (error, result) => {
      if (room.pending !== ticket || !rooms.has(room.id)) return;
      room.pending = null;
      const frame = result?.frame;
      if (error || !frame?.match?.state || ![0,1].includes(frame.side) || frame.revision !== revision+1) {
        if (!room.frame) for (const member of room.members) member.team = null;
        publish(room);
        lobby.to(room.id).emit("notice", "操作を確定できませんでした。編成・手番・APを確認してください。");
        return;
      }
      room.frame = frame;
      publish(room, result.events);
    });
  }
  function start(room) {
    if (!room.frame && !room.pending && connected(room) && room.members.every(m => m.team)) resolve(room);
  }
  lobby.on("connection", socket => {
    const reject = message => socket.emit("notice", message);
    socket.on("enter", (data = {}) => {
      if (socket.data.room || !data) return;
      let room = rooms.get(data.id);
      let member;
      if (data.token) {
        member = room?.members.find(m=>m.token === data.token);
        if (!member) return socket.emit("closed","再接続できる部屋がありません。");
        if (member.socket) member.socket.disconnect();
      } else {
        const name = String(data.name || "").trim().slice(0,20);
        if (!name) return reject("名前を入力してください。");
        if (data.create) {
          if (!["owned","draw"].includes(data.mode) || !fields.names.includes(data.field)) return reject("モードと地形を選んでください。");
          let id;
          do { id = generateRoomId(); } while (rooms.has(id));
          room = {id, mode:data.mode, field:data.field, members:[], round:1, frame:null};
          rooms.set(id, room);
        }
        if (!room || room.members.length >= 2) return reject("部屋が見つからないか、満員です。");
        member = {name, token:crypto.randomUUID(), seed:crypto.randomInt(1,0xffffffff)};
        room.members.push(member);
      }
      member.socket = socket;
      socket.data.room = room;
      socket.data.side = room.members.indexOf(member);
      socket.join(room.id);
      socket.emit("joined", {id:room.id,token:member.token});
      if (room.members.every(m=>m.socket)) clearTimeout(room.expiry);
      publish(room);
      start(room);
    });
    socket.on("prepare", data => {
      const room = socket.data.room;
      if (!room || room.pending || room.frame || room.round !== data?.round) return reject("編成を更新できません。");
      const member = room.members[socket.data.side];
      if (data.team && !validTeam(data.team)) return reject("出撃可能なユニットを1〜6体選んでください。");
      if (room.mode === "draw" && (!validTeam(data.draft?.units) ||
        data.team?.some(unit=>!data.draft.units.some(row=>row.id===unit.id)))) return reject("抽選した編成を確認してください。");
      member.draft = data.draft;
      member.team = data.team || null;
      publish(room);
      start(room);
    });
    socket.on("confirm", data => {
      const room = socket.data.room;
      if (!room?.frame || room.started || room.pending || !connected(room) || room.frame.finished ||
          data?.round !== room.round || data.revision !== room.frame.revision ||
          room.members[socket.data.side].confirmed) return reject("確認状態が変わりました。");
      room.members[socket.data.side].confirmed = true;
      room.started = room.members.every(m => m.confirmed);
      publish(room);
    });
    socket.on("action", data => {
      const room = socket.data.room;
      if (!room?.started || !room.frame || room.frame.finished || !connected(room) || room.pending ||
        room.frame.side !== socket.data.side || data?.round !== room.round || data.revision !== room.frame.revision)
        return reject("手番または接続状態を確認してください。");
      resolve(room, data.command);
    });
    socket.on("rematch", () => {
      const room = socket.data.room;
      if (!room?.frame?.finished) return;
      room.members[socket.data.side].rematch = true;
      if (room.members.every(m=>m.rematch)) prepare(room);
      publish(room);
    });
    socket.on("leave", () => {
      if (socket.data.room) close(socket.data.room,"対戦ルームを終了しました。");
    });
    socket.on("disconnect", () => {
      const room = socket.data.room;
      if (!room) return;
      room.members[socket.data.side].socket = null;
      clearTimeout(room.expiry);
      room.expiry = setTimeout(()=>close(room,"再接続の待ち時間が終了しました。"), 5*60*1000);
      room.expiry.unref();
      publish(room);
    });
  });
}
module.exports = {installGachaDuel};
