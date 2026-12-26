# Map-Panel: Vercel forwarding only

The panel and all its data live on the work server. This repository holds only the small
Vercel function that sends every visitor to the same page on the server:

- from the company network (public address in `MP_OFFICE_IPS`, default `85.132.108.234`)
  -> `http://172.25.60.81:4000/maps-panel/...`
- from anywhere else -> `https://maps-panel-server.tail0c483d.ts.net/maps-panel/...`

Optional Vercel environment variables: `MP_OFFICE_IPS`, `MP_OFFICE_URL`, `MP_REDIRECT_URL`.
Open `<vercel address>/_ip` to see which address Vercel sees and where it sends you.
