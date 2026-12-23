# Vendored browser libraries

These files are served from this site so the studio works without a third-party CDN.

| Library | Version | License | Source | Local files |
| --- | --- | --- | --- | --- |
| JSZip | 3.10.1 | MIT | https://github.com/Stuk/jszip | `jszip.min.js`, `JSZIP-LICENSE.txt` |
| lamejs (`@breezystack/lamejs`) | 1.2.7 | LGPL-3.0 | https://github.com/gideonstele/lamejs | `lamejs.iife.js`, `LAMEJS-LICENSE.txt`, `LGPL-3.0.txt` |
| Lucide | 0.468.0 | ISC | https://lucide.dev | icons are inlined in `../index.html`; `LUCIDE-LICENSE.txt` |

The MP3 encoder is loaded only when an MP3 export is requested. lamejs is the JavaScript port of LAME; the upstream LAME project is at https://lame.sourceforge.io/.
