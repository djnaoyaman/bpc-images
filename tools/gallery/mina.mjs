import assert from 'node:assert/strict';
const origin = 'https://djnaoyaman.github.io';
const publicPath = /^\/bpc-images\/(?:|(?:arcs|episodes)\/[a-z0-9-]+\.html)$/;
export const validPath = p => publicPath.test(p);
const style = '<link rel="stylesheet" href="/bpc-images/mina-consent.css?v=20261228">';
const panel = '<div class="mina-consent" data-mina-consent></div>';
const tag = p => '<script defer src="/bpc-images/mina-analytics.js?v=20261228" data-mina-page="'+p+'"></script>';
export function decorate(html,url) {
 const u=new URL(url);
 // Preview, alternate hostname, noncanonical and unapproved route: no tag.
 if(u.origin!==origin||u.search||u.hash||!validPath(u.pathname))return html;
 assert.equal((html.match(/<\/head>/g)||[]).length,1);
 assert.equal((html.match(/<\/footer>/g)||[]).length,1);
 assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
 assert(html.includes('rel="canonical" href="'+u.href+'"'));
 assert(!/data-mina-consent|data-mina-page/.test(html));
 return html.replace('</head>',style+tag(u.pathname)+'</head>').replace('</footer>',panel+'</footer>');
}
export function removeDecoration(html,p) {
 for(const part of [style,tag(p),panel]) {
  assert.equal(html.split(part).length,2,'missing or repeated MINA block '+p);
  html=html.replace(part,'');
 }
 return html;
}
