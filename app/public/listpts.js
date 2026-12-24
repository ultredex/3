"use strict";var UdxPts=(()=>{var k=Object.defineProperty;var H=Object.getOwnPropertyDescriptor;var R=Object.getOwnPropertyNames;var U=Object.prototype.hasOwnProperty;var V=(t,i)=>{for(var n in i)k(t,n,{get:i[n],enumerable:!0})},Z=(t,i,n,o)=>{if(i&&typeof i=="object"||typeof i=="function")for(let l of R(i))!U.call(t,l)&&l!==n&&k(t,l,{get:()=>i[l],enumerable:!(o=H(i,l))||o.enumerable});return t};var G=t=>Z(k({},"__esModule",{value:!0}),t);var q={};V(q,{bubR:()=>z,makePtsLayer:()=>Y,mercX:()=>W,mercY:()=>X,mergeBubbles:()=>C,logoZoom:()=>udxLogoZ,logoKit:()=>udxLogoKit()});var z=(t,i=6)=>{let n=i<3?.74:i<4?.82:i<5?.92:1;return Math.max(12*n,Math.min(23,11+3.1*Math.log10(t+1))*n)},K=t=>t>=1e4?Math.round(t/1e3)+"k":t>=1e3?(t/1e3).toFixed(1).replace(/\.0$/,"")+"k":String(t);function C(t,i=6){let n=t.slice().sort((o,l)=>l.n-o.n);for(let o=0;o<6;o++){let l=[],h=!1;for(let r of n){let e=null,m=1/0;for(let a of l){let f=Math.hypot(a.x-r.x,a.y-r.y);f<(a.r+r.r)*.9&&f<m&&(m=f,e=a)}if(e){let a=e.n+r.n;e.x=(e.x*e.n+r.x*r.n)/a,e.y=(e.y*e.n+r.y*r.n)/a,e.wx=(e.wx*e.n+r.wx*r.n)/a,e.wy=(e.wy*e.n+r.wy*r.n)/a,e.n=a,e.m+=r.m,e.r=z(e.n,i),e.x0=Math.min(e.x0,r.x0),e.y0=Math.min(e.y0,r.y0),e.x1=Math.max(e.x1,r.x1),e.y1=Math.max(e.y1,r.y1),h=!0}else l.push({...r})}if(n=l.sort((r,e)=>e.n-r.n),!h)break}return n}var W=t=>(t+180)/360,X=t=>{let i=Math.sin(Math.max(-85.0511,Math.min(85.0511,t))*Math.PI/180);return .5-Math.log((1+i)/(1-i))/(4*Math.PI)};
// dex213: on the Dots layer, a brand location is a round logo sprite once the
// map is at zoom 8 or closer. Measured on a 1280x800 desktop: national
// Starbucks (34,980 locations) is zoom 4, with about 16,600 points in view
// painted down to about 3,340 cells; a fitted Pennsylvania view is zoom 7,
// about 3,600 in view, and the dot radius is 2 because more than 3,000 points
// are in view, so cities pile up. Zoom 8 is the first level where a
// state-scale frame separates (central Pennsylvania: 1,014 in view, 851
// painted). Below 8 the colored dot stays. Each brand is fetched at most
// once and rasterized once per radius and device pixel ratio into one
// offscreen canvas: a round clip and a 1px white ring. Points blit that
// canvas with drawImage. There is no image element and no DOM node per
// point. Logos load only for brands in view, at most 4 fetches at a time,
// and never at boot. The URL is the one app.js already resolved with
// _udxLogo (the dex row's th via Ie, plus the existing local map). A missing
// URL, a failed fetch, a blank decode, or a CORS/ORB-tainted canvas keeps
// the colored dot.
var udxLogoZ=8,udxLogoCap=4,udxLogoImg=new Map,udxLogoCv=new Map,udxLogoBusy=0,udxLogoQ=[],udxLogoSeen=new Set,udxLogoKick=0;
function udxLogoKey(t,i,n){return t+"|"+i+"|"+n}
function udxRaster(t,i,n){
  let o=Math.ceil((i+1.5)*2*n),l=document.createElement("canvas");
  l.width=l.height=o;
  let h=l.getContext("2d"),r=o/n/2;
  h.scale(n,n);
  h.save();
  h.beginPath();
  h.arc(r,r,Math.max(.5,i-.5),0,Math.PI*2);
  h.clip();
  h.drawImage(t,r-i,r-i,i*2,i*2);
  h.restore();
  let px=h.getImageData(0,0,o,o),ink=0,step=Math.max(1,o/6|0),rad=i*n;
  for(let y=0;y<o;y+=step)for(let x=0;x<o;x+=step){
    let dx=x-o/2,dy=y-o/2;
    if(dx*dx+dy*dy>rad*rad)continue;
    if(px.data[(y*o+x)*4+3]>10)ink++;
  }
  if(!ink)throw new Error("blank");
  h.beginPath();
  h.arc(r,r,i,0,Math.PI*2);
  h.lineWidth=1;
  h.strokeStyle="#fff";
  h.stroke();
  return l
}
function udxLogoAny(t){if(!t)return null;let p=t+"|";for(let [k,v] of udxLogoCv)if(v&&k.startsWith(p))return v;return null}
function udxLogoSprite(t,i,n){
  if(!t)return null;
  let o=udxLogoKey(t,i,n);
  if(udxLogoCv.has(o))return udxLogoCv.get(o);
  let l=udxLogoImg.get(t);
  if(!l||l.st!=="ok"||!l.img)return null;
  try{let h=udxRaster(l.img,i,n);return udxLogoCv.set(o,h),h}catch(e){return udxLogoCv.set(o,null),null}
}
function udxLogoPump(){for(;udxLogoBusy<udxLogoCap&&udxLogoQ.length;)udxLogoQ.shift()()}
function udxLogoFetch(t,i,n,o){
  if(!t||udxLogoImg.has(t))return;
  udxLogoImg.set(t,{st:"wait",img:null});
  udxLogoQ.push(function(){
    udxLogoBusy++;
    let l=new Image;
    l.crossOrigin="anonymous";
    l.onload=function(){
      udxLogoBusy--;
      let h=udxLogoImg.get(t),r=null;
      h.img=l;h.st="ok";
      try{r=udxRaster(l,i,n)}catch(e){r=null}
      udxLogoCv.set(udxLogoKey(t,i,n),r);
      o&&o();
      udxLogoPump();
    };
    l.onerror=function(){
      udxLogoBusy--;
      udxLogoImg.get(t).st="bad";
      udxLogoCv.set(udxLogoKey(t,i,n),null);
      o&&o();
      udxLogoPump();
    };
    l.src=t;
  });
  udxLogoPump();
}
function udxLogoWant(t,i,n,o,l,h){
  let r=t&&t.lg;if(!r)return;
  udxLogoSeen.clear();
  for(let e=0;e<n;e++){
    let m=r[t.g[i[e]]];
    if(!m||udxLogoSeen.has(m))continue;
    udxLogoSeen.add(m);
    udxLogoFetch(m,o,l,h);
  }
}
function udxLogoReset(){udxLogoImg.clear();udxLogoCv.clear();udxLogoBusy=0;udxLogoQ.length=0;udxLogoSeen.clear()}
function udxLogoKit(){return{zoom:udxLogoZ,cap:udxLogoCap,reset:udxLogoReset,sprite:udxLogoSprite,want:function(t,i,n,o){for(let l of t)udxLogoFetch(l,i,n,o)},stat:function(){return{imgs:udxLogoImg.size,busy:udxLogoBusy,queued:udxLogoQ.length,cached:udxLogoCv.size}}}}
function j(t,i,n,o){let l=Math.ceil((t+1.5)*2*o),h=document.createElement("canvas");h.width=h.height=l;let r=h.getContext("2d");return r.scale(o,o),r.beginPath(),r.arc(l/o/2,l/o/2,t,0,Math.PI*2),r.fillStyle=i,r.fill(),r.lineWidth=1,r.strokeStyle=n,r.stroke(),h}function Y(){return new(L.Layer.extend({initialize(){this._d=null,this._b=null,this._hl=-1,this._fill="",this._ink="",this._rtok=0,this._stat={inView:0,painted:0,ms:0}},onAdd(t){this._map=t,this._c=L.DomUtil.create("canvas","udx-pts leaflet-zoom-hide"),this._h=L.DomUtil.create("canvas","udx-pts leaflet-zoom-hide");let i=t.getPane("udxPts")??t.createPane("udxPts");i.style.zIndex="450",i.style.pointerEvents="none";for(let n of[this._c,this._h])n.style.position="absolute",n.style.pointerEvents="none",i.appendChild(n);t.on("moveend zoomend resize viewreset",this._onView,this),this._redraw()},onRemove(t){this._c.remove(),this._h.remove(),t.off("moveend zoomend resize viewreset",this._onView,this),this._map=null},setPoints(t){return this._prov=null,this._d=t,this._b=null,this._hl=-1,this._redraw()},setBubbles(t,i=null){return this._prov=null,this._b=t,this._d=i,this._hl=-1,this._redraw()},setProvider(t){return this._prov=t,this._hl=-1,this._redraw()},setBrand(t,i){t=t||"",i=i||(t?"#fff":"");if(this._fill===t&&this._ink===i)return this;return this._fill=t,this._ink=i,this._redraw()},refresh(){return this._redraw()},rowOf(t){let i=this._d;return i&&t>=0&&t<i.n?i.g[t]:-1},bubbles(){return(this._bub??[]).map(t=>({k:t.k,n:t.n,x:Math.round(t.x),y:Math.round(t.y),r:Math.round(t.r),m:t.m,z:t.z}))},highlight(t){t!==this._hl&&(this._hl=t,this._drawHl())},stat(){return this._stat},_frame(t){let i=this._map,n=i.getSize(),o=Math.min(window.devicePixelRatio||1,2),l=i.containerPointToLayerPoint([0,0]);L.DomUtil.setPosition(t,l),(t.width!==n.x*o||t.height!==n.y*o)&&(t.width=n.x*o,t.height=n.y*o,t.style.width=n.x+"px",t.style.height=n.y+"px");let h=t.getContext("2d");h.setTransform(o,0,0,o,0,0),h.clearRect(0,0,n.x,n.y);let r=i.getPixelOrigin(),e=256*Math.pow(2,i.getZoom());return{x:h,w:n.x,h:n.y,dpr:o,sc:e,ox:r.x+l.x,oy:r.y+l.y}},_viewKey(){let t=this._map,i=t.getSize(),n=t.getPixelOrigin(),o=t.containerPointToLayerPoint([0,0]);return`${t.getZoom()}|${n.x},${n.y}|${o.x},${o.y}|${i.x}x${i.y}|${window.devicePixelRatio}`},_onView(){this._map&&this._viewKey()!==this._vk&&this._redraw()},_redraw(){this._resolveDrawn&&this._resolveDrawn();let t=()=>{},i=new Promise(c=>{t=c});if(this._resolveDrawn=t,!this._map)return t(),i;let n=this._rtok=(this._rtok||0)+1;this._vk=this._viewKey();let o=performance.now();if(this._prov){let c=this._prov();this._b=c.bub,this._d=c.pts}let l=this._frame(this._c),h=this._d,{x:r,w:e,h:m,dpr:a,sc:f,ox:S,oy:B}=l;this._grid=null,this._bub=null;let D=(c,p)=>{if(!(n!==this._rtok||!this._map)){if(this._b){let _=[];for(let s of this._b){if(!s.n)continue;let w=s.wx*f-S,d=s.wy*f-B,u=z(s.n,this._map.getZoom());w<-40||d<-40||w>e+40||d>m+40||_.push({k:s.k,x:w,y:d,r:u,n:s.n,z:s.z?1:0,m:1,wx:s.wx,wy:s.wy,x0:s.wx,y0:s.wy,x1:s.wx,y1:s.wy,zm:0})}let x=C(_,this._map.getZoom());r.textAlign="center",r.textBaseline="middle";for(let s of x)s.x<-s.r||s.y<-s.r||s.x>e+s.r||s.y>m+s.r||(r.beginPath(),r.arc(s.x,s.y,s.r,0,Math.PI*2),r.fillStyle=this._fill||"rgba(17,17,17,0.88)",r.fill(),r.lineWidth=2,r.strokeStyle="#fff",r.stroke(),r.font=`700 ${s.r<11?9.5:s.r<13?10.5:11}px system-ui, -apple-system, sans-serif`,r.fillStyle=this._ink||"#fff",r.fillText(K(s.n),s.x,s.y+.5),c+=s.n);this._bub=x}this._stat={inView:c,painted:p,ms:Math.round((performance.now()-o)*10)/10},this._drawHl(),this.onDraw&&this.onDraw(this._stat),n===this._rtok&&t()}};if(!h||!h.n)return D(0,0),i;let v=new Float32Array(h.n),M=new Float32Array(h.n),I=new Int32Array(h.n),g=0,y=0,A=()=>{if(n!==this._rtok||!this._map)return;let c=performance.now(),k=0;for(;g<h.n;){if((k++&127)===0&&performance.now()-c>=32){setTimeout(A,0);return}let u=h.wx[g]*f-S,b=h.wy[g]*f-B;u>=-6&&b>=-6&&u<=e+6&&b<=m+6&&(v[y]=u,M[y]=b,I[y++]=g),g++}let p=y>3e3?2:y>300?3:4.5,_=12,cols=Math.ceil(e/_)+1,rows=Math.ceil(m/_)+1,head=new Int32Array(cols*rows).fill(-1),next=new Int32Array(y),u=0,grid=()=>{if(n!==this._rtok||!this._map)return;let c=performance.now(),k=0;for(;u<y;){if((k++&127)===0&&performance.now()-c>=32){setTimeout(grid,0);return}let b=Math.max(0,Math.min(rows-1,M[u]/_|0))*cols+Math.max(0,Math.min(cols-1,v[u]/_|0));next[u]=head[b],head[b]=u++}this._grid={px:v,py:M,vis:I,head,next,cols,rows,G:_,r:p,nv:y},setTimeout(E,0)};grid()},E=()=>{if(n!==this._rtok||!this._map||!this._grid)return;let c=this._grid.r,logos=!!(h.lg&&this._map.getZoom()>=udxLogoZ),p=j(c,this._fill||"#111","#fff",a),_=p.width/a/2,x=Math.max(1,Math.floor(c)),s=Math.ceil(e/x)+2,w=Math.ceil(m/x)+2,d=new Uint8Array(s*w),u=0,b=0,T=()=>{if(n!==this._rtok||!this._map)return;let F=performance.now();for(;u<y&&performance.now()-F<32;){let $=v[u],O=M[u],P=((O/x|0)+1)*s+($/x|0)+1;if(P>=0&&P<d.length&&!d[P]){d[P]=1;let sp=p,hh=_;if(logos){let url=h.lg[h.g[I[u]]];if(url){let ls=udxLogoSprite(url,c,a)||udxLogoAny(url);if(ls)sp=ls,hh=ls.width/a/2}}r.drawImage(sp,$-hh,O-hh,sp.width/a,sp.height/a);b++}u++}if(u<y){setTimeout(T,0);return}D(y,b)};if(logos)udxLogoWant(h,I,y,c,a,()=>{if(udxLogoKick||!this._map)return;udxLogoKick=1;requestAnimationFrame(()=>{udxLogoKick=0;this._map&&this._redraw()})});T()};return A(),i},_drawHl(){if(!this._map)return;let t=this._d,i=this._grid;if(!t||!i||this._hl<0){this._hOff||(this._h.style.display="none",this._hOff=!0);return}this._hOff&&(this._h.style.display="",this._hOff=!1);let n=this._frame(this._h),rad=Math.max(i.r+2.25,4.5);n.x.lineWidth=2;n.x.strokeStyle="#fff";for(let h=0;h<i.nv;h++){let r=i.vis[h];if(t.g[r]!==this._hl)continue;n.x.beginPath();n.x.arc(i.px[h],i.py[h],rad,0,Math.PI*2);n.x.stroke()}},hit(t,i){if(this._bub){let e=null,m=1/0;for(let a of this._bub){let f=(a.x-t)**2+(a.y-i)**2;f<=a.r*a.r&&f<m&&(m=f,e=a)}if(e)return e.m>1||e.z||!e.k?{zoom:{x0:e.x0,y0:e.y0,x1:e.x1,y1:e.y1,wx:e.wx,wy:e.wy}}:{k:e.k}}let n=this._grid;if(!n)return null;let o=t/n.G|0,l=i/n.G|0,h=-1,r=100;for(let e=l-1;e<=l+1;e++)for(let m=o-1;m<=o+1;m++)if(!(m<0||e<0||m>=n.cols||e>=n.rows))for(let a=n.head[e*n.cols+m];a>=0;a=n.next[a]){let f=(n.px[a]-t)**2+(n.py[a]-i)**2;f<r&&(r=f,h=a)}return h>=0?{i:n.vis[h]}:null}}))}return G(q);})();
