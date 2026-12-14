// This entire bundle runs only in the opaque-origin preview iframe.
import React from 'react';
import * as client from 'react-dom/client';
import * as dom from 'react-dom';
import { transform } from 'sucrase';

const modules = { react: React, 'react-dom': dom, 'react-dom/client': client };
function load(name) {
  if (Object.hasOwn(modules, name)) return modules[name];
  throw new Error(`이 미리보기에서는 ${name} 패키지를 불러올 수 없습니다. React만 지원합니다.`);
}
window.runExample = (source) => {
  try {
    const code = source.trim().startsWith('<') ? `export default () => (${source.trim().replace(/;$/, '')})` : source;
    const { code: compiled } = transform(code, { transforms: ['typescript', 'jsx', 'imports'], production: true });
    const exports = {};
    // Common examples either export a component, define App, or mount a root themselves.
    const candidate = code.match(/(?:function|class|const|let|var)\s+([A-Z][\w$]*)\b/)?.[1] || 'App';
    Object.assign(window, React, { React, ReactDOM: { ...dom, ...client } });
    const evaluate = new Function('require', 'exports', `${compiled}\n;return exports.default ?? (typeof App !== 'undefined' ? App : typeof ${candidate} !== 'undefined' ? ${candidate} : undefined);`);
    const Component = evaluate(load, exports);
    if (!/\bcreateRoot\s*\(/.test(code)) {
      if (!Component) throw new Error('JSX 또는 export default로 내보낸 컴포넌트를 입력하세요.');
      client.createRoot(document.getElementById('root'), { onUncaughtError: window.reportExampleError }).render(React.isValidElement(Component) ? Component : React.createElement(Component));
    }
  } catch (error) { window.reportExampleError(error); }
};
