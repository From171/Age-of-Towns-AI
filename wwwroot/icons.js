// 线形界面图标与手绘物资徽记，全部内嵌，离线使用。
const paths = {
shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM12 6v11M8 10h8',
route:'M6 16a3 3 0 1 0 0 6 3 3 0 1 0 0-6M18 2a3 3 0 1 0 0 6 3 3 0 1 0 0-6M9 19h9a3.5 3.5 0 0 0 0-7H6a3.5 3.5 0 0 1 0-7h9',
fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 12h6m-3-3v6',
map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
town:'M2 21h20M4 21V9l4 3V8l4-5 4 5v4l4-3v12M10 21v-5h4v5M12 3V1h5v3h-4',
scale:'M12 3v17M7 21h10M3 6h18M5 6l-4 9h8L5 6m14 0-4 9h8l-4-9M1 15q4 5 8 0m6 0q4 5 8 0',
book:'M12 6Q6 3 2 5v15q4-2 10 1 6-3 10-1V5q-4-2-10 1v15M6 9l3 1m6 0 3-1',
gear:'M9 3l1-1h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 4-3-1-2 1-1 2h-4l-1-2-3-2-2 1-2-4 2-2v-3L2 8l2-4 3 1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1-2 3m0 3v.1',
undo:'M9 4 3 10l6 6M4 10h10q7 0 7 9',
next:'m6 5 7 7-7 7m8-14 7 7-7 7',
calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h3m4 0h3m-10 3h3',
people:'M16 21v-2a7 6 0 0 0-14 0v2m11-14a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-3q6 3 0 7m1 3q4 1 4 7',
policy:'M3 21h18M4 18h16M5 8h14M2 6l10-4 10 4zM6 10v6m4-6v6m4-6v6m4-6v6',
quill:'M3 22 16 9m-10 9q-1-6 5-11 5-4 11-5l-2 7-4 2 3 1-5 5z',
check:'m4 12 5 5L20 6',
right:'m9 5 7 7-7 7',
chart:'M3 3v18h18M7 16v-4m5 4V6m5 10V9',
back:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M4 20l2-2',
};
const icon = name => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
const goodsArt = [
`<g stroke="#985a13"><path d="M8 42 33 8M18 43l18-24" stroke-width="3"/>
<g fill="#edaf2f"><path d="M30 14Q28 5 39 2q0 9-9 12M26 20q-9-7-2-15 6 7 2 15m0 0q5-9 15-6-6 9-15 6M20 28q-10-6-4-16 7 6 4 16m0 0q5-9 16-5-7 8-16 5M14 36Q3 33 8 21q8 5 6 15m0 0q6-8 16-4-6 8-16 4"/></g></g><path d="M29 42q-7-9 13-17-1 12-13 17" fill="#95a055" stroke="#617034"/>`,
`<path fill="#68778d" d="M3 33 9 16 23 6l12 4 10 22-13 8-19 1Z"/><path fill="#9aaac1" d="M9 16 23 6l12 4-7 8-13 4Z"/><path fill="#495977" d="m15 22 13-4 1 14-16 9z"/><path fill="#c6d0dc" d="m3 33 6-17 6 6-2 19Z"/><path fill="#8496aa" d="m19 36 6-9 12-5 8 10-6 9-11 2z"/><path fill="#546079" d="m28 43 5-11 12 0-6 9Z"/>`,
`<g stroke="#784623"><path fill="#9c582a" d="m4 28 23-12 13 12-21 13Z"/><path fill="#b8763d" d="m16 32 20-13q10-1 9 12L26 44Z"/><path fill="#c18346" d="M9 19 29 5q10-1 10 12L20 30Z"/><path d="m22 18 14-9m-9 21 10-6M20 24l14-9" stroke="#8b4e23"/>${[[11,34],[22,37],[15,24]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="8" fill="#efc581"/><circle cx="'+x+'" cy="'+y+'" r="4" fill="#db9855"/>').join('')}</g>`,
`<path stroke="#7b4927" fill="#c38344" d="m6 40 28-33 5 4L12 44zM10 12l5-4 27 31-5 5z"/><path fill="#768692" d="M6 7q9-4 24 2l-6 6-9-1-6 7-6-6Z"/><path fill="#b4bfca" d="m3 15 6 6 3-4-6-6zM23 8l6-6 16 14-6 7z"/><path fill="#758290" d="m24 8 16 14-3 3-16-13Z"/>`,
`<path d="M12 44L28 8M23 45L35 19M16 40L12 17" stroke="#859446" stroke-width="4"/><g fill="#a293dc" stroke="#625d93"><circle cx="28" cy="9" r="7"/><circle cx="12" cy="15" r="7"/><circle cx="36" cy="19" r="6"/></g><path stroke="#e9bc62" stroke-width="5" d="M10 32l18 6"/>`,
`<path fill="#7488b8" stroke="#3e5376" d="M16 5L3 14l6 11 6-4-3 21h24l-3-21 6 4 6-11-13-9q-8 12-16 0Z"/><path d="M16 5l11 14v22M32 5l-9 10M14 28h20" stroke="#ffe2a2" stroke-width="3" fill="none"/>`,
`<path fill="#353d4b" d="M2 34l7-18 13-9 15 5 9 21-12 9-22-1Z"/><path fill="#747b8e" d="M9 16l13-9 15 5-10 8-12 4z"/><path fill="#535e72" d="M16 33l14-9 10 12-16 7Z"/>`,
`<path d="M4 16Q5 42 24 42T44 16" fill="#ba734c" stroke="#80472d"/><ellipse cx="24" cy="16" rx="20" ry="8" fill="#efb277" stroke="#63392b"/><ellipse cx="24" cy="16" rx="15" ry="5" fill="#884734"/><path d="M7 25q16 11 34 0" stroke="#ffcf85" stroke-width="3" fill="none"/>`,
`<g stroke="#80520e" fill="#d79426">${[[30,29],[30,23],[30,17],[30,11],[15,36],[15,30],[15,24]].map(([x,y])=>'<path d="M'+(x-12)+' '+y+'v5a12 5 0 0 0 24 0v-5z"/><ellipse cx="'+x+'" cy="'+y+'" rx="12" ry="5" fill="#ffcf57"/><ellipse cx="'+x+'" cy="'+y+'" rx="7" ry="2.7" fill="#eda52b" stroke="#bd7c22"/>').join('')}</g>`,
`<g stroke="#4c635b"><path fill="#8aa59a" d="M1 34q0-12 12-12 9 1 11 14H1zM24 36q0-13 10-14 12 0 13 14z"/><circle cx="12" cy="16" r="7" fill="#9db6a0"/><circle cx="36" cy="16" r="7" fill="#9db6a0"/><path fill="#397867" d="M9 42q1-15 15-16 14 0 15 16Z"/><circle cx="24" cy="17" r="10" fill="#61a18a"/></g>`];
const art=i=>'<svg class="art" viewBox="0 0 48 48" aria-hidden="true" stroke="#47515b" stroke-width="1.4" stroke-linejoin="round">'+goodsArt[i]+'</svg>';
