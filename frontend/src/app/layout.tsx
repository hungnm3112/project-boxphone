import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/common/toast_provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'BoxPhone Control & Automation Platform',
  description:
    'Hệ thống quản lý tập trung, truyền phát màn hình thời gian thực & tự động hóa kịch bản dàn 38+ Android BoxPhone',
};

/**
 * Strips DOM attributes injected by browser security/adblock extensions
 * (e.g. Bitdefender `bis_skin_checked`, `bis_register`, `__processed_*`)
 * before and during React Hydration so Next.js 16 never throws false Hydration errors.
 */
const STRIP_EXTENSION_ATTRS_SCRIPT = `(function(){
  function isExtAttr(n){return n==='bis_skin_checked'||n==='bis_register'||n.indexOf('bis_')===0||n.indexOf('__processed_')===0;}
  function cleanEl(el){if(!el||!el.attributes)return;for(var i=el.attributes.length-1;i>=0;i--){var a=el.attributes[i].name;if(isExtAttr(a))el.removeAttribute(a);}}
  function cleanTree(root){if(!root)return;cleanEl(root);if(root.querySelectorAll){var all=root.querySelectorAll('[bis_skin_checked],[bis_register]');for(var i=0;i<all.length;i++)cleanEl(all[i]);}}
  cleanTree(document.documentElement);
  var obs=new MutationObserver(function(list){for(var i=0;i<list.length;i++){var m=list[i];if(m.type==='attributes'&&m.attributeName&&isExtAttr(m.attributeName)){m.target.removeAttribute(m.attributeName);}else if(m.type==='childList'){for(var j=0;j<m.addedNodes.length;j++)cleanTree(m.addedNodes[j]);}}});
  obs.observe(document.documentElement,{attributes:true,childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',function(){cleanTree(document.documentElement);},{capture:true,once:true});
  setTimeout(function(){obs.disconnect();},4500);
})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          id="strip-browser-ext-attrs"
          dangerouslySetInnerHTML={{ __html: STRIP_EXTENSION_ATTRS_SCRIPT }}
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-surface text-slate-100"
      >
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
