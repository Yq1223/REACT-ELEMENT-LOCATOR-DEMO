import React from 'react';

/* ---------- 自定义组件 ---------- */
function MyButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 16px',
        borderRadius: '6px',
        border: '1px solid #3b82f6',
        background: '#3b82f6',
        color: '#fff',
        cursor: 'pointer',
        fontSize: '14px',
      }}
    >
      {children}
    </button>
  );
}

function UserInfo({ name, role }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span style={{ fontWeight: 600 }}>{name}</span>
      <span style={{ color: '#6b7280', fontSize: '13px' }}>{role}</span>
    </div>
  );
}

/* ---------- 主组件 ---------- */
export default function App() {
  const [count, setCount] = React.useState(0);
  const [trackingLogs, setTrackingLogs] = React.useState([]);

  // 监听埋点保存事件
  React.useEffect(() => {
    function onTrackingSave(e) {
      const { uniqueKey, data } = e.detail;
      setTrackingLogs((prev) => [
        ...prev,
        { uniqueKey, data, time: new Date().toLocaleTimeString() },
      ]);
    }
    window.addEventListener('locator-tracking-save', onTrackingSave);
    return () => window.removeEventListener('locator-tracking-save', onTrackingSave);
  }, []);

  return (
    <div style={{ maxWidth: 520, margin: '40px auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '24px', marginBottom: '8px' }}>
        React Element Locator Demo
      </h1>
      <p style={{ color: '#6b7280', marginBottom: '24px' }}>
        点击右下角
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '4px',
          padding: '2px 8px', borderRadius: '12px',
          border: '1px solid #1677ff', background: 'rgba(22,119,255,0.06)',
          color: '#1677ff', fontWeight: 500, margin: '0 4px', verticalAlign: 'middle',
        }}>
          ⚙ 开发工具
        </span>
        打开菜单，开启「埋点标注」后点击任意元素即可录入埋点信息。
      </p>

      <div style={{ padding: '16px', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '16px' }}>
        <UserInfo name="张三" role="前端工程师" />
      </div>

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <MyButton onClick={() => setCount((c) => c - 1)}>−</MyButton>
        <span style={{ minWidth: 40, textAlign: 'center', fontSize: '18px', fontWeight: 600 }}>{count}</span>
        <MyButton onClick={() => setCount((c) => c + 1)}>+</MyButton>
      </div>

      {count !== 0 && (
        <p style={{ marginTop: '12px', color: count > 0 ? '#16a34a' : '#dc2626' }}>
          当前计数：{count}
        </p>
      )}

      <p style={{ marginTop: '32px', fontSize: '13px', color: '#9ca3af' }}>
        这是一个 Fragment 节点，不会注入 data-unique-key。
      </p>

      {/* 埋点日志展示 */}
      {trackingLogs.length > 0 && (
        <div style={{ marginTop: '24px', padding: '16px', borderRadius: '8px', background: '#f9fafb', border: '1px solid #e5e7eb' }}>
          <h3 style={{ fontSize: '14px', marginBottom: '12px', color: '#374151' }}>📋 埋点记录</h3>
          {trackingLogs.map((log, i) => (
            <div key={i} style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px', fontFamily: 'monospace' }}>
              <span style={{ color: '#9ca3af' }}>[{log.time}]</span>{' '}
              <span style={{ color: '#1677ff' }}>{log.uniqueKey}</span>
              {' → '}
              {log.data.isTask
                ? `任务埋点 | ${log.data.nodeType} | ${log.data.taskType || '(未填)'}`
                : `普通埋点 | ${log.data.note || '(未填)'}`
              }
            </div>
          ))}
        </div>
      )}
    </div>
  );
}