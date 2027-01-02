/* Profile research and browser-local actions; shared data loaded before this script. */
(function(){
  "use strict";
  const root=document.getElementById("sr-profile-research"); if(!root)return;
  const storageKeys={watch:"sr-watchlist-v1",compare:"sr-compare-v1"};
  const keyOf=s=>s.name.trim().toLowerCase()+"||"+s.region.trim().toLowerCase();
  const h=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const status=document.getElementById("sr-profile-feedback");
  const watch=document.getElementById("sr-profile-save"),compare=document.getElementById("sr-profile-compare"),inquiry=document.getElementById("sr-profile-inquiry");
  const actions=document.getElementById("sr-profile-actions");
  const dataAvailable=typeof stallions!=="undefined"&&Array.isArray(stallions);
  const record=dataAvailable?stallions.find(s=>keyOf(s)===root.dataset.registryKey):null;
  const audited=root.dataset.verification||"";
  const provisional=audited==="pending"||audited==="reference";
  function read(k){try{const a=JSON.parse(localStorage.getItem(k)||"[]");return {ok:true,list:Array.isArray(a)?a.filter(v=>typeof v==="string"):[]}}catch(_){return {ok:false,list:[]}}}
  function sync(){
    if(!record)return;
    const w=read(storageKeys.watch),c=read(storageKeys.compare);
    watch.setAttribute("aria-pressed",String(w.list.includes(keyOf(record))));watch.textContent=w.list.includes(keyOf(record))?"★ Saved":"☆ Save to Watchlist";
    compare.setAttribute("aria-pressed",String(c.list.includes(keyOf(record))));compare.textContent=c.list.includes(keyOf(record))?"✓ Added to Comparison":"＋ Add to Compare";
  }
  function toggle(kind){
    if(!record)return;const key=storageKeys[kind],result=read(key),id=keyOf(record);let items=[...new Set(result.list)];
    if(!result.ok){status.textContent="Browser storage is unavailable. Open the main directory to use its session-based research tools.";return}
    const was=items.includes(id);
    if(!was&&kind==="compare"&&items.length>=3){status.textContent="Comparison already contains three stallions. Open Compare to remove one.";return}
    items=was?items.filter(x=>x!==id):[...items,id];
    try{localStorage.setItem(key,JSON.stringify(items));status.textContent=was?"Removed from "+(kind==="watch"?"watchlist.":"comparison."):kind==="watch"?"Saved to My Watchlist on this browser.":"Added to comparison ("+items.length+"/3)."}catch(_){status.textContent="Browser storage is unavailable. Your selection was not saved."}
    sync();
  }
  const overview=document.getElementById("sr-profile-overview-values"), racing=document.getElementById("sr-profile-racing-values"),progeny=document.getElementById("sr-profile-progeny-values"),auctions=document.getElementById("sr-profile-auction-values"),selector=document.getElementById("sr-profile-auction-year");
  const box=(label,value,note)=>'<div class="sr-research-stat"><span class="sr-research-label">'+h(label)+'</span><strong class="sr-research-value">'+h(value||"Not available")+'</strong>'+(note?'<p class="sr-research-note">'+h(note)+'</p>':'')+'</div>';
  function unavailable(label){return box(label,"Not available","No linked registry observation")}
  function metric(label,m){return box(label,m.text,m.note)}
  function auction(){
    const year=selector.value;const stages={weanling:"Weanlings",yearling:"Yearlings",twoYearOld:"Two-year-olds in training"};const fields={gross:"Gross sales",average:"Average sale price",median:"Median sale price",top:"Highest price",offered:"Offered",sold:"Sold"};
    auctions.innerHTML=Object.entries(stages).map(([key,title])=>{
      const sales=record&&!provisional?lbSales(record,year,key):{};
      const observed=Object.entries(fields).map(([field,label])=>[label,record?lbSalesValue(sales,field):"Not available"]).filter(([,value])=>value!=="Not available");
      const offered=record?lbNumber(sales.offered):null,sold=record?lbNumber(sales.sold):null,clearance=offered!==null&&offered>0&&sold!==null&&sold<=offered?(sold/offered*100).toFixed(1)+"%":null;
      if(clearance)observed.push(["Clearance rate",clearance]);
      const detail=observed.map(([label,value])=>'<div><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>').join("");
      return '<article class="sr-sale-card"><h4>'+h(title)+'</h4>'+(detail?'<dl>'+detail+'</dl>':'<p class="sr-research-note"><strong>Not available</strong> · No verified '+h(year)+' results entered.</p>')+'<p class="sr-research-note">'+h(record?lbSaleNote(sales):"No linked registry observation")+'</p></article>';
    }).join("");
  }
  if(record){
    watch.hidden=audited==="reference";compare.hidden=audited==="reference";inquiry.hidden=provisional;
    inquiry.href="/?region="+encodeURIComponent(record.region)+"&stallion="+encodeURIComponent(record.name)+"#submit";
    watch.addEventListener("click",()=>toggle("watch"));compare.addEventListener("click",()=>toggle("compare"));window.addEventListener("storage",sync);window.addEventListener("pageshow",sync);sync();
    if(audited){
      overview.innerHTML=box("2027 published fee",provisional?"Not available":record.fee,provisional?"Current nomination not verified":"Source checked January 2, 2027; confirm final terms with the farm.")+box(provisional?"Registry-recorded farm / association":"Standing farm",record.farm,record.region+(provisional?" · not verified":""))+box("Sire line",record.profilePedigree||record.line,provisional?"Recorded pedigree; verify identity":"Registry record");
    }else{
      overview.innerHTML=box("Published registry fee / season",record.fee,"Confirm fees and availability with the standing farm.")+box("Standing farm",record.farm,record.region)+box("Pedigree / sire line",record.line,"Registry listing");
    }
    if(record.sourceUrl&&!provisional&&!audited){try{const u=new URL(record.sourceUrl);if(["https:","http:"].includes(u.protocol)){const link=document.createElement("a");link.className="sr-research-link";link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Published roster / source";overview.after(link)}}catch(_){}}
    racing.innerHTML=provisional?unavailable("Career racing earnings"):metric("Career racing earnings",lbRead(record,"career"));
    progeny.innerHTML=provisional?unavailable("2027 progeny earnings")+unavailable("2026 progeny earnings")+unavailable("Lifetime progeny earnings"):metric("2027 progeny earnings · year to date",lbRead(record,"annual","2027"))+metric("2026 progeny earnings · recorded snapshot",lbRead(record,"annual","2026"))+metric("Lifetime progeny earnings",lbRead(record,"lifetime"));
  }else{
    overview.innerHTML=box("Registry linkage","Not linked","Refer to the published profile above. A matching regional directory record has not been verified.");
    racing.innerHTML=unavailable("Career racing earnings");
    progeny.innerHTML=unavailable("2027 progeny earnings")+unavailable("2026 progeny earnings")+unavailable("Lifetime progeny earnings");
    status.textContent="This profile is not linked to a directory record for saving or comparison. The original profile information remains available.";
  }
  selector.addEventListener("change",auction);auction();
  const heading=document.querySelector("main h1");const hero=heading?.closest(".hero,.profile-card");
  if(hero&&actions&&hero.parentElement){hero.after(actions)}
})();
