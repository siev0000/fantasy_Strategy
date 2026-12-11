// Ignore late completions after cancellation. A newer request owns its own lock.
export function createV39GachaEntry(onChange){
  let active=null;
  return {
    get pending(){return active!==null;},
    cancel(){
      if(!active)return;
      active=null;
      onChange(false);
    },
    async run(load,valid,open,onError){
      if(active||!valid())return false;
      const token={};
      active=token;
      onChange(true);
      try{
        const loaded=await load();
        if(active!==token||!valid())return false;
        open(loaded);
        return true;
      }catch(error){
        if(active===token)onError(error);
        return false;
      }finally{
        if(active===token){
          active=null;
          onChange(false);
        }
      }
    }
  };
}
