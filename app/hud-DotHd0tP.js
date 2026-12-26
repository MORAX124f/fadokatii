function e(e,t,n){let r=document.createElement(`pre`);r.id=`hud`,document.body.append(r),setInterval(()=>{let{render:i,memory:a}=e.renderer.info;r.textContent=`${t.fps.toFixed(0)} fps  ${t.ms.toFixed(1)} ms${t.capped?`  cap 30`:``}
${t.tier}  dpr ${t.ratio.toFixed(2)}  ${e.size.x}×${e.size.y}
${i.calls} calls  ${(i.triangles/1e3).toFixed(0)}k tris
${a.geometries} geometries  ${a.textures} textures
${n.scene}  ${n.t.toFixed(1)} s  ${n.ending}`},500)}export{e as hud};