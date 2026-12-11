'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Notif = {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  link: string | null;
  created_at: string;
};

export default function NotificationsPage() {
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetchNotifs();
  }, []);

  async function del(mode: 'selected' | 'read' | 'all', ids: string[] = []) {
    const q = mode === 'all' ? 'همه‌ی اعلان‌ها حذف شود؟ این کار برگشت‌پذیر نیست.'
      : mode === 'read' ? 'اعلان‌های خوانده‌شده حذف شوند؟'
      : ids.length + ' اعلان حذف شود؟';
    if (!window.confirm(q)) return;
    setBusy(true); setMsg('');
    const r = await supabase.rpc('delete_my_notifications', { p_ids: ids, p_mode: mode });
    setBusy(false);
    if (r.error) {
      setMsg(/delete_my_notifications/.test(r.error.message) ? 'قابلیت حذف هنوز فعال نشده است (فایل SQL شماره‌ی ۲۳ اجرا نشده).' : 'حذف انجام نشد: ' + r.error.message);
      return;
    }
    setSel([]);
    if (mode === 'read') await fetchNotifs();
    else setNotifs((cur) => cur.filter((n) => (mode === 'all' ? false : !ids.includes(n.id))));
    setMsg(Number(r.data || 0).toLocaleString('fa-IR') + ' اعلان حذف شد.');
  }

  async function fetchNotifs() {
    const userRes = await supabase.auth.getUser();
    const user = userRes.data.user;
    if (!user) { window.location.href = '/auth'; return; }

    const res = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    setNotifs(res.data || []);
    setLoading(false);

    const unreadIds = (res.data || []).filter(n => !n.is_read).map(n => n.id);
    if (unreadIds.length > 0) {
      await supabase.from('notifications').update({ is_read: true }).in('id', unreadIds);
    }
  }

  function timeAgo(dateStr: string) {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'همین الان';
    if (diffMin < 60) return diffMin + ' دقیقه پیش';
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return diffHour + ' ساعت پیش';
    const diffDay = Math.floor(diffHour / 24);
    return diffDay + ' روز پیش';
  }

  if (loading) {
    return (
      <main style={{minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center"}}>
        <p style={{color:"#1e3a8a"}}>در حال بارگذاری...</p>
      </main>
    );
  }

  return (
    <main style={{minHeight:"100vh", background:"#f3f4f6", padding:"32px 16px"}} dir="rtl">
      <div style={{maxWidth:"600px", margin:"0 auto"}}>

        <h1 style={{fontSize:"22px", fontWeight:"bold", color:"#1e3a8a", marginBottom:"16px"}}>
          اعلان‌ها
        </h1>

        {notifs.length > 0 && (
          <div style={{display:"flex", gap:"8px", flexWrap:"wrap", alignItems:"center", marginBottom:"14px"}}>
            <label style={{fontSize:"13px", display:"flex", gap:"6px", alignItems:"center", cursor:"pointer"}}>
              <input type="checkbox" checked={sel.length === notifs.length}
                onChange={(e) => setSel(e.target.checked ? notifs.map((n) => n.id) : [])} />
              انتخاب همه
            </label>
            <button disabled={busy || sel.length === 0} onClick={() => del('selected', sel)}
              style={{background:"#dc2626", color:"white", border:"none", borderRadius:"8px", padding:"6px 14px", fontSize:"13px", cursor:"pointer", opacity: busy || sel.length === 0 ? 0.5 : 1}}>
              حذف انتخاب‌شده‌ها{sel.length > 0 ? ' (' + sel.length.toLocaleString('fa-IR') + ')' : ''}
            </button>
            <button disabled={busy} onClick={() => del('read')}
              style={{background:"#fee2e2", color:"#dc2626", border:"none", borderRadius:"8px", padding:"6px 14px", fontSize:"13px", cursor:"pointer"}}>
              حذف خوانده‌شده‌ها
            </button>
            <button disabled={busy} onClick={() => del('all')}
              style={{background:"#fee2e2", color:"#991b1b", border:"none", borderRadius:"8px", padding:"6px 14px", fontSize:"13px", cursor:"pointer"}}>
              حذف همه
            </button>
          </div>
        )}
        {msg && <p style={{fontSize:"13px", color:"#065f46", marginBottom:"10px"}}>{msg}</p>}

        {notifs.length === 0 ? (
          <div style={{background:"white", borderRadius:"12px", padding:"32px", textAlign:"center", color:"#9ca3af"}}>
            هیچ اعلانی ندارید
          </div>
        ) : (
          notifs.map((n) => {
            const content = (
              <div style={{background: n.is_read ? "white" : "#eff6ff", borderRadius:"12px", padding:"16px", marginBottom:"12px", border: n.is_read ? "1px solid #f3f4f6" : "1px solid #bfdbfe"}}>
                <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"6px"}}>
                  <p style={{fontWeight:"bold"}}>{n.title}</p>
                  <span style={{fontSize:"12px", color:"#9ca3af"}}>{timeAgo(n.created_at)}</span>
                </div>
                <p style={{color:"#6b7280", fontSize:"14px"}}>{n.message}</p>
              </div>
            );

            const check = (
              <input type="checkbox" aria-label="انتخاب" checked={sel.includes(n.id)}
                onChange={() => setSel((c) => c.includes(n.id) ? c.filter((x) => x !== n.id) : [...c, n.id])}
                style={{marginTop:"18px", flexShrink:0}} />
            );
            return (
              <div key={n.id} style={{display:"flex", gap:"10px", alignItems:"flex-start"}}>
                {check}
                <div style={{flex:1, minWidth:0}}>
                  {n.link ? <a href={n.link} style={{textDecoration:"none", display:"block"}}>{content}</a> : content}
                </div>
                <button onClick={() => del('selected', [n.id])} disabled={busy} title="حذف"
                  style={{background:"none", border:"none", color:"#9ca3af", fontSize:"18px", cursor:"pointer", marginTop:"12px"}}>×</button>
              </div>
            );
          })
        )}

      </div>
    </main>
  );
}