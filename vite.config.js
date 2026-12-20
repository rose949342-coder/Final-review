import {defineConfig} from 'vite'
export default defineConfig({
  base:'./',
  build:{
    target:'es2022',
    // 文档解析器只在导入时加载，完整离线预缓存由构建脚本生成。
    chunkSizeWarningLimit:4600,
    assetsInlineLimit:5120,
  },
  server:{host:'127.0.0.1',fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.verify/**','**/private/**']},watch:{ignored:['**/.verify/**','**/delivery/**','**/private/**']}},
  preview:{host:'127.0.0.1'},
})
