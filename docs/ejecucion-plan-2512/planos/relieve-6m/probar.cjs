const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PW || 'playwright');

async function probar(){
  const ruta=pathToFileURL(process.argv[2]).href;
  const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--disable-background-networking','--enable-unsafe-swiftshader']});
  const fallos=[], salidas=[];
  try {
    let n=0;
    for(const movil of [false,true]){
      const p=await b.newPage({offline:true,reducedMotion:'reduce',viewport:movil?{width:390,height:844}:{width:1440,height:930}});
      p.setDefaultTimeout(15000);
      p.on('request',r=>{if(/^https?:/.test(r.url())) salidas.push(r.resourceType())});
      p.on('pageerror',e=>fallos.push(e.message));
      await p.goto(ruta);
      const click=s=>p.locator(s).first().click();
      const elegir=async(nombre,v)=>{
        if(movil && await p.locator('details.mas:not([open])').count()) await click('details.mas summary');
        const opcion=p.locator('input[name="'+nombre+'"][value="'+v+'"]');
        if(!await opcion.isChecked()) await opcion.check();
        if(movil && await p.locator('details.mas[open]').count()) await click('details.mas summary');
      };
      await p.evaluate(()=>document.fonts.ready);
      assert(await p.evaluate(()=>document.fonts.check('16px Manrope')));
      for(const id of ['vita','mkt','comp','auto']){
        await p.evaluate(id=>location.hash=id,id);
        await p.waitForSelector('.esc .mundo[data-id='+id+']');
        for(const modo of ['inm','prod']){
          await elegir('exp',modo);
          for(const luz of ['cla','osc']){
            await elegir('luz',luz);
            await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>r())));
            const datos=await p.locator('.mundo').evaluate(m=>({
              imagen:m.querySelector('.objeto').naturalWidth,
              desborde:[...m.querySelectorAll('.sigue,.grupos,.dec,.m-lat,.m-barra,.lista-c,.hoy')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className),
              ancho:document.documentElement.scrollWidth-innerWidth,
              visible:m.querySelector('.escena').offsetWidth>0,
              animaciones:m.getAnimations({subtree:true}).length
            }));
            assert.equal(datos.imagen,990);
            assert.deepEqual(datos.desborde,[]);
            assert(datos.ancho<3);
            assert.equal(datos.visible,modo==='inm');
            assert.equal(datos.animaciones,0);
            n++;
          }
        }
        await elegir('exp','inm');
        const mesa=p.locator('a.escena');
        await mesa.focus();
        await p.keyboard.press('Enter');
        await p.waitForSelector('.visor canvas:visible',{timeout:25000});
        const huella=()=>p.locator('.visor canvas').evaluate(c=>c.toDataURL('image/webp',.5).length);
        const a=await huella();
        await click('[data-giro="1"]');
        await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        assert.notEqual(a,await huella());
        await p.keyboard.press('Escape');
        assert(await mesa.evaluate(e=>e===document.activeElement));
        await click('.dec [data-dec]');
        await click('[data-des]');
        await click('.sigue [data-ir=siguiente]');
        const borrador=p.locator('.ch-ed textarea');
        await borrador.fill('Ensayo local');
        await elegir('exp','prod');
        await elegir('luz','cla');
        assert.equal(await borrador.inputValue(),'Ensayo local');
        if(movil){
          await click('.ch-cab [data-ir=ficha]');
          await click('.c-ficha [data-ir=chat]');
        }
        await click('.ch-ed [type=submit]');
        await click('.ch-ok [data-ir=hoy]');
        await elegir('exp','inm');
        await click('.mundo nav [data-ir=lista]');
        assert.deepEqual(await p.locator('[data-grupo]').evaluateAll(es=>es.map(e=>e.dataset.grupo)),['captados','prioritarios','seguimiento','todas','incidencias']);
        await click('.mundo nav [data-ir=hoy]');
      }
      await p.close();
    }
    const p=await b.newPage({offline:true});
    p.on('request',r=>{if(/^https?:/.test(r.url())) salidas.push(r.resourceType())});
    p.on('pageerror',e=>fallos.push(e.message));
    await p.addInitScript(()=>{
      const obtener=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(tipo,...args){
        return tipo==='webgl2' ? null : obtener.call(this,tipo,...args);
      };
    });
    await p.goto(ruta+'#vita');
    await p.locator('.escena').click();
    await p.waitForSelector('.visor .compatible:visible',{timeout:3500});
    await p.locator('.atajos button').first().click();
    await p.waitForSelector('.ch-ed',{timeout:3500});
    await p.locator('#ver-sala').click();
    const sala=p.frameLocator('.sala-local iframe');
    // Sin aceleración el inicio abre directamente la lista, sin puerta tridimensional.
    await sala.locator('#lista li button').first().waitFor({state:'visible',timeout:15000});
    assert.equal(await sala.locator('#lista li button').count(),4);
    await p.locator('.sala-local button').click();
    await p.locator('iframe').waitFor({state:'detached',timeout:3500});
    assert(await p.locator('.ch-ed').isVisible());
    assert.deepEqual(fallos,[]);
    assert.deepEqual(salidas,[]);
    console.log(n,'combinaciones y 8 recorridos completos. Sin errores ni solicitudes HTTP. Alternativa sin WebGL verificada.');
  } finally {await b.close()}
}
probar().catch(e=>{console.error(e);process.exitCode=1});
