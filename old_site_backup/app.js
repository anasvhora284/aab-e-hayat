(function(){
  const DATA = window.BOOK_DATA || [];
  const $ = (s,el=document)=>el.querySelector(s);
  const state = {
    chapter: 0,
    page: 0,
    view: 'hero',
    query: '',
    size: parseInt(localStorage.getItem('aab-font')||'17',10),
    theme: localStorage.getItem('aab-theme')||'light'
  };
  const main = $('#main');
  const sidebar = $('#sidebar');
  const list = $('#chapterList');

  const ICON = {
    left:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>',
    right:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>',
    up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>'
  };

  function applyTheme(){
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.style.setProperty('--reader-size', state.size+'px');
    localStorage.setItem('aab-theme', state.theme);
    localStorage.setItem('aab-font', String(state.size));
    $('#themeIcon').innerHTML = state.theme==='dark'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>';
  }

  function buildList(){
    const q = state.query.trim().toLowerCase();
    const filtered = DATA.map((c,i)=>({c,i})).filter(({c})=>{
      if(!q) return true;
      return String(c.id)===q || c.title.toLowerCase().includes(q) || ('chapter '+c.id).includes(q);
    });
    list.innerHTML = filtered.map(({c,i})=>
      `<button class="chapter-item ${i===state.chapter&&state.view==='reader'?'active':''}" data-i="${i}">
         <span class="chapter-num">${c.id}</span>
         <span>Chapter ${c.id}</span>
         <span class="pages">${c.pages.length}p</span>
       </button>`).join('') || '<p style="padding:10px;color:var(--muted);font-size:13px">No chapters found.</p>';
    list.querySelectorAll('.chapter-item').forEach(b=>b.addEventListener('click',()=>{
      openChapter(+b.dataset.i); if(window.innerWidth<=720) sidebar.classList.remove('open');
    }));
  }

  function heroHTML(){
    const pages = DATA.reduce((a,c)=>a+c.pages.length,0);
    return `<div class="wrap">
      <div class="hero">
        <div class="hero-cover"><img src="cover.svg" alt="Aab-e-Hayat cover"></div>
        <div>
          <span class="hero-badge">Roman English · Hinglish</span>
          <h1>Aab-e-Hayat</h1>
          <div class="sub">The Water of Life</div>
          <p>The long-awaited sequel to <em>Peer-e-Kamil</em>. Follow Salar Sikandar and Imama Hashim into married life, faith, family and the struggle for a life rooted in purpose. A fan-translated Roman English reading edition.</p>
          <button class="btn" id="startBtn">${ICON.book} Start Reading</button>
          <div class="meta-row">
            <div class="meta"><b>145</b><span>Chapters</span></div>
            <div class="meta"><b>${pages}</b><span>Pages</span></div>
            <div class="meta"><b>Umera Ahmed</b><span>Original author</span></div>
            <div class="meta"><b>Miss__Khan</b><span>Translation</span></div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function render(){
    if(state.view==='hero'){
      main.innerHTML = heroHTML();
      $('#startBtn').addEventListener('click',()=>openChapter(0));
      document.title = 'Aab-e-Hayat — Reading Edition';
    } else {
      const c = DATA[state.chapter];
      const total = c.pages.length;
      const pct = Math.round(((state.chapter + (state.page+1)/total)/DATA.length)*100);
      main.innerHTML = `<div class="wrap">
        <div class="reader-head">
          <div class="kicker">Chapter ${c.id} of ${DATA.length}</div>
          <h2>${c.title.replace(/^Chapter\s+\d+\s*-\s*/i,'')}</h2>
          <img src="divider.svg" alt="">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        <article class="page-card" id="pageCard">${c.pages[state.page]}</article>
        <div class="page-foot">
          <span class="page-num">Page ${state.page+1} of ${total}</span>
          <div class="nav-btns">
            <button id="prevPage" ${state.page===0?'disabled':''}>${ICON.left} Previous</button>
            <button id="nextPage" ${state.page===total-1?'disabled':''}>Next ${ICON.right}</button>
          </div>
        </div>
        <div class="chapter-nav">
          <button id="prevCh" ${state.chapter===0?'disabled':''}>${ICON.left} Previous chapter</button>
          <button id="nextCh" ${state.chapter===DATA.length-1?'disabled':''}>Next chapter ${ICON.right}</button>
        </div>
      </div>`;
      $('#prevPage').addEventListener('click',()=>{if(state.page>0){state.page--;render();scrollTop()}});
      $('#nextPage').addEventListener('click',()=>{if(state.page<total-1){state.page++;render();scrollTop()}});
      $('#prevCh').addEventListener('click',()=>{if(state.chapter>0)openChapter(state.chapter-1)});
      $('#nextCh').addEventListener('click',()=>{if(state.chapter<DATA.length-1)openChapter(state.chapter+1)});
      document.title = `Chapter ${c.id} · Aab-e-Hayat`;
    }
    buildList();
  }

  function openChapter(i){
    if(!DATA[i]) return;
    state.chapter=i; state.page=0; state.view='reader'; render(); scrollTop();
  }
  function scrollTop(){ main.scrollTop=0; }

  // Controls
  $('#themeBtn').addEventListener('click',()=>{state.theme=state.theme==='dark'?'light':'dark';applyTheme()});
  $('#fontDown').addEventListener('click',()=>{state.size=Math.max(13,state.size-1);applyTheme()});
  $('#fontUp').addEventListener('click',()=>{state.size=Math.min(26,state.size+1);applyTheme()});
  $('#menuBtn').addEventListener('click',()=>sidebar.classList.toggle('open'));
  $('#search').addEventListener('input',e=>{state.query=e.target.value;buildList()});
  $('#homeBtn').addEventListener('click',()=>{state.view='hero';render();scrollTop()});
  $('#toTop').addEventListener('click',()=>main.scrollTo({top:0,behavior:'smooth'}));
  main.addEventListener('scroll',()=>{$('#toTop').classList.toggle('show',main.scrollTop>500)});
  document.addEventListener('keydown',e=>{
    if(state.view!=='reader') return;
    if(e.key==='ArrowRight'){const t=DATA[state.chapter].pages.length-1;if(state.page<t){state.page++;render();scrollTop()}}
    if(e.key==='ArrowLeft'){if(state.page>0){state.page--;render();scrollTop()}}
  });

  applyTheme();
  render();
})();
