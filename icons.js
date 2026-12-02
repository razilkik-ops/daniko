'use strict';

const paths = {
  search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 6 6"/>',
  user:'<circle cx="12" cy="7" r="4.3"/><path d="M3.3 21v-2c0-4.1 3.8-6.3 8.7-6.3s8.7 2.2 8.7 6.3v2z"/>',
  bag:'<path d="M3.5 7.5h17l.6 14H3z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
  cart:'<path d="M2 3h3l2.4 12h12l2.3-9H6"/><circle cx="9" cy="20" r="1.25"/><circle cx="18" cy="20" r="1.25"/>',
  arrow:'<path d="M2 12h19m-6-6 6 6-6 6"/>',check:'<path d="m5 12 4 4 10-10"/>',
  close:'<path d="m5 5 14 14m0-14L5 19"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  up:'<path d="m6 15 6-6 6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
  leaf:'<path d="M4 20C3 9 10 4 21 3c-1 10-5 18-15 15M3 22 17 7"/>',
  fire:'<path d="M14 2c1 6-4 8-3 12-3-1-4-3-4-5-4 4-5 9-.7 12.5M14 2c-.8 6.2 6 7.6 4.7 12.1l1.9-2.6C24 17 21 21 17 23"/>',
  wind:'<path d="M2 8h13a3.1 3.1 0 1 0-3.1-3.1M1 12h18a3 3 0 1 1-3 3M5 17h5a2.8 2.8 0 1 1-2.8 2.8"/>',
  pack:'<path d="M5 3h14v2l-1 2 2 12v3H4v-3L6 7 5 5zM6 6h12M9 10h6"/>',
  gem:'<path d="m2 8 5-5h10l5 5-10 14zm0 0h20M12 22 7 8l5-5 5 5z"/>',
  truck:'<path d="M2 5h12v13H7m-5-4v4h1m11-10h4l4 5v5h-2m-6 0h2M2 9h6m-7 3h5"/><circle cx="5.2" cy="18.5" r="2"/><circle cx="18" cy="18.5" r="2"/>',
  cup:'<path d="M3 9h15v3c0 6-3 9-7.5 9S3 17.5 3 12zM18 10h2a3 3 0 0 1 0 6h-3M5 22h12M8 7c-2-3 3-3 1-6m4 6c-2-3 3-3 1-6"/>',
  box:'<path d="m2 7 10-5 10 5v11l-10 5-10-5zM2 7l10 5 10-5m-10 5v11M7 4.5l10 5V13"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  card:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 9h20M5 15h4"/>',
  transfer:'<path d="M2 7h17m-4-4 4 4-4 4M5 17h17m-4-4 4 4-4 4"/>',
  phone:'<path d="m7 3-3 1c-4 5 8 20 15 17l2-3-5-4-2 2c-3-1-5-3-6-6l2-2z"/>',
  mail:'<rect x="2" y="5" width="20" height="14" rx="1"/><path d="m3 6 9 7 9-7"/>',
  tag:'<path d="m2 14 11-11h8v8L10 22z"/><circle cx="17.5" cy="6.5" r="1"/>',
  lock:'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/>',
  edit:'<path d="m3 16 12-12 5 5L8 21l-6 1zm10-10 5 5"/>',
  heart:'<path d="M12 21S1.7 14.5 2 8.4c.3-5.8 7.4-7.3 10-2.3 2.7-5 9.7-3.5 10 2.3C22.3 14.5 12 21 12 21z"/>',
  chocolate:'<path d="m2 17 12-14 8 3-12 15zm0 0v2l8 4 12-15V6M8 10l8 3m-12 1 8 3M18 5 6 19"/>',
  nut:'<path d="M11 5c3-4 8-3 9 1s-1 9-5 11M5 8c5-4 10 0 10 5 0 5-5 9-9 7-5-2-5-8-1-12zM4 18c4-1 4-7 8-8M12 6l4-1"/>',
  flower:'<circle cx="12" cy="12" r="2"/><path d="M10 10C2 4 12-2 13 8c3-9 11-3 3 3 10-2 8 8 0 4 5 8-5 11-5 2-4 8-12 1-4-3-9 0-7-9 3-4z"/>',
  fruit:'<path d="M12 7c-4-5-13 2-7 11 2 4 5 4 7 3 3 1 6 1 8-4 4-9-2-13-8-10zm0 0c0-4 3-6 6-6"/>',
  espresso:'<rect x="2" y="2" width="19" height="6" rx="1.7"/><path d="M4 8v12h17v2H2V8m8 0v3m-3 2h7v3a3 3 0 0 1-6 0v-3zm7 1h2v2h-2"/>',
  moka:'<path d="M6 3h12l-2.5 9h-7zM8 12h8l2.5 9h-13zM5 3l7-2 7 2m-.5 1h3v6l-4 3"/>',
  filter:'<path d="M3 2h18l-7 10h-4zM5 13h14M9 14l-5 8h16l-5-8"/>',
  press:'<path d="M4 6h13v14H4zM2 6h17L15 3H7zM10 3V1m7 8h4v8h-4M2 22h17"/>',
  cezve:'<path d="M5 8h11c-2 6 5 11 1 13H4C0 18 7 14 5 8zm-1-3h12l-1 3M16 7l6-5"/>',
  bean:'<path d="M13 1C6-.3 2 7 3 14c.5 6 4 9 8 9 5 0 9-6 10-13 .5-5-2-8-6-9 2 8-6 12-3 21C7 14 15 9 13 1z" fill="currentColor" stroke="none"/>'
};
function icon(name, cls='') {
  return '<svg class="icon '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||'')+'</svg>';
}
