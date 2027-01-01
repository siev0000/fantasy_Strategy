import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';

export async function startTestBrowser(){
  const require=createRequire(import.meta.url);
  const {chromium}=require(require.resolve('playwright',{paths:[
    process.cwd(),join(process.env.CODEX_HOME || join(homedir(),'.codex'),'skills','develop-web-game')
  ]}));
  const server=await createServer({configFile:'frontend/vite.config.mjs',mode:'teston',
    server:{host:'127.0.0.1',port:0,open:false},logLevel:'error'});
  let browser;
  try{
    await server.listen();
    browser=await chromium.launch();
  }catch(error){
    await server.close();
    throw error;
  }
  return {
    async openPage(width){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[];
      page.on('pageerror',error=>errors.push(String(error.stack||error)));
      page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,350));});
      await page.goto(server.resolvedUrls.local[0],{waitUntil:'networkidle'});
      await page.locator('[data-v39-test-tools]').click();
      // The title screen imports the world and test modules only on demand.
      await page.locator('[data-test-tab="unit"]').waitFor({state:'visible'});
      await page.evaluate(()=>window.closeV39TestTools());
      return {page,errors};
    },
    async close(){try{await browser.close();}finally{await server.close();}}
  };
}
