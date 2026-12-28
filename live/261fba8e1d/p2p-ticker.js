var a,e=!0;onmessage=t=>{if(t.data==="ok"){e=!0;return}clearInterval(a),e=!0,t.data>0&&(a=setInterval(()=>{e&&(e=!1,postMessage(0))},t.data))};
//# sourceMappingURL=p2p-ticker.js.map
