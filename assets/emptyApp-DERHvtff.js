import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";import{et as t,n,t as r}from"./emptyStarter-DjkUSQ7p.js";import{t as i}from"./id-CuCXEX_F.js";var a=`1.0.0`;function o(e){return`sepzok.user.${e.trim()}`}var s=e({buildEmptyApp:()=>c});function c(e){let s=e.now??Date.now(),c=e.name,l=e.hint,u=e.id??i(`app`);return{id:u,name:c,description:``,packageKey:o(u),packageVersion:a,files:{"index.html":`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <title>${c}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app" ${r}="1">
    <h1>${c}</h1>
    <p>${l}</p>
  </main>
  <script type="module" src="./main.js"><\/script>
</body>
</html>`,"styles.css":n,"shared/records.js":t,"main.js":`// await records.add({title}); await records.list(); await records.state.get(key, defaultValue)
console.log('Sepzok app ready');`},entry:`index.html`,messages:[],createdAt:s,updatedAt:s,role:`app`}}export{o as i,s as n,a as r,c as t};