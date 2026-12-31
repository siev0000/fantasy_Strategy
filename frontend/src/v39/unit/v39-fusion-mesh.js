// Each vertex travels a different distance around the vortex, stretching the image
// along the arc before its width and radius collapse into the center.
const meshColumns = 4;
const meshRows = 12;
const textureSize = 144;

function buildMesh(cx,cy,initialAngle,initialRadius,size,progress) {
  const remaining = 1 - progress ** 1.7;
  const radius = initialRadius * remaining;
  const orbit = initialAngle + 1.75 * progress ** 1.6;
  const tangentDirection = Math.cos(initialAngle) < 0 ? -1 : 1;
  const blend = Math.min(1,progress * 2.8);
  const bend = 7.2 * progress ** 1.15;
  const width = size * remaining * (1 - .75 * blend);
  const length = size * remaining * (1 + 2.4 * Math.sin(Math.PI * progress));
  const anchorX = cx + radius * Math.cos(orbit);
  const anchorY = cy + radius * Math.sin(orbit);
  return Array.from({length:meshRows + 1},(_,row)=>{
    const v = row / meshRows - .5;
    const theta = orbit + v * bend * tangentDirection;
    const rowRadius = radius * (1 - .6 * v * blend * tangentDirection);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    return Array.from({length:meshColumns + 1},(_,column)=>{
      const u = column / meshColumns - .5;
      const curvedRadius = rowRadius + u * width * tangentDirection;
      const x = anchorX + u * width;
      const y = anchorY + v * length;
      return {
        x:x + (cx + curvedRadius * cos - x) * blend,
        y:y + (cy + curvedRadius * sin - y) * blend
      };
    });
  });
}

function paintTriangle(context,texture,sx,sy,dx,dy,a,b,c) {
  const xx = (b.x - a.x) / dx;
  const xy = (b.y - a.y) / dx;
  const yx = (c.x - a.x) / dy;
  const yy = (c.y - a.y) / dy;
  context.save();
  context.beginPath();
  // Extend the clip by a subpixel to cover seams from adjacent antialiased edges.
  const centerX = (a.x + b.x + c.x) / 3;
  const centerY = (a.y + b.y + c.y) / 3;
  for (const point of [a,b,c]) {
    const x = point.x - centerX;
    const y = point.y - centerY;
    const fringe = .55 / Math.max(1,Math.hypot(x,y));
    context.lineTo(point.x + x * fringe,point.y + y * fringe);
  }
  context.closePath();
  context.clip();
  context.transform(xx,xy,yx,yy,a.x - xx * sx - yx * sy,a.y - xy * sx - yy * sy);
  context.drawImage(texture,0,0);
  context.restore();
}

function paintMesh(context,texture,mesh) {
  const dx = textureSize / meshColumns;
  const dy = textureSize / meshRows;
  for (let row = 0; row < meshRows; row++) {
    for (let column = 0; column < meshColumns; column++) {
      const a = mesh[row][column];
      const b = mesh[row][column + 1];
      const c = mesh[row + 1][column];
      const d = mesh[row + 1][column + 1];
      paintTriangle(context,texture,column * dx,row * dy,dx,dy,a,b,c);
      paintTriangle(context,texture,(column + 1) * dx,(row + 1) * dy,-dx,-dy,d,c,b);
    }
  }
}

export async function makeV39FusionTexture(art,flipX=false) {
  const image = new Image();
  image.src = art.src;
  await image.decode();
  const frame = art.sheetFrame;
  const frameWidth = image.naturalWidth / (frame?.columns || 1);
  const frameHeight = image.naturalHeight / (frame?.rows || 1);
  const scale = textureSize / Math.max(frameWidth,frameHeight);
  const width = frameWidth * scale;
  const height = frameHeight * scale;
  const texture = document.createElement("canvas");
  texture.width = texture.height = textureSize;
  const context = texture.getContext("2d");
  if (flipX) context.setTransform(-1,0,0,1,textureSize,0);
  context.drawImage(image,
    frameWidth * (frame?.column || 0),frameHeight * (frame?.row || 0),frameWidth,frameHeight,
    (textureSize - width) / 2,(textureSize - height) / 2,width,height
  );
  return texture;
}

export async function playV39FusionMesh(canvas,center,artwork,duration) {
  if (!canvas || !center || !artwork.length || artwork.some(art=>!art?.src)
      || globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const startedAt = performance.now();
  const context = canvas.getContext("2d");
  if (!context) return;
  let textures;
  try {
    textures = await Promise.all(artwork.map(art=>makeV39FusionTexture(art)));
  } catch {
    return; // The DOM portraits still play if any image is missing or unreadable.
  }
  if (!canvas.isConnected || performance.now() - startedAt > duration * .5) return;

  const bounds = canvas.getBoundingClientRect();
  canvas.width = Math.max(1,Math.round(bounds.width));
  canvas.height = Math.max(1,Math.round(bounds.height));
  const origin = center.getBoundingClientRect();
  const cx = origin.left - bounds.left;
  const cy = origin.top - bounds.top;
  const radius = Math.min(window.innerWidth * .28,155);
  const size = Math.min(canvas.width * .34,window.innerHeight * .22,180);

  function draw(now) {
    if (!canvas.isConnected) return;
    const progress = Math.min(1,(now - startedAt) / duration);
    context.clearRect(0,0,canvas.width,canvas.height);
    if (progress >= 1) return;
    for (const [index,texture] of textures.entries()) {
      const angle = Math.PI + index * Math.PI * 2 / textures.length;
      paintMesh(context,texture,buildMesh(cx,cy,angle,radius,size,progress));
    }
    canvas.style.opacity = String(Math.min(1,(1 - progress) * 7));
    requestAnimationFrame(draw);
  }
  canvas.dataset.fusionMeshActive = "";
  draw(performance.now());
}
