'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useMyPerms } from '@/lib/useMyPerms';
import { can } from '@/lib/permissions';
import { Modal, Field, inputStyle } from '@/components/admin/ui';

type Ticket = {
  id: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
  user_id: string;
};

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  const myPerms = useMyPerms();
  const canDelete = can(myPerms.perms, 'support', 'delete');
  const [filter, setFilter] = useState<'all' | 'open' | 'answered' | 'closed'>('all');
  const [sel, setSel] = useState<string[]>([]);
  const [delIds, setDelIds] = useState<string[] | null>(null);
  const [delReason, setDelReason] = useState('');
  const [delBusy, setDelBusy] = useState(false);
  const [delMsg, setDelMsg] = useState('');
  const [info, setInfo] = useState('');

  async function confirmDelete() {
    if (!delIds) return;
    if (!delReason.trim()) { setDelMsg('ثبت دلیل حذف الزامی است'); return; }
    setDelBusy(true); setDelMsg('');
    const r = await supabase.rpc('admin_delete_support_tickets', { p_ids: delIds, p_reason: delReason.trim() });
    setDelBusy(false);
    if (r.error) {
      setDelMsg(/admin_delete_support_tickets/.test(r.error.message) ? 'ابتدا فایل SQL شماره‌ی ۲۳ را اجرا کنید' : r.error.message);
      return;
    }
    setInfo(Number(r.data || 0).toLocaleString('fa-IR') + ' تیکت حذف شد (نسخه‌ی کامل در «تاریخچه تغییرات» می‌ماند).');
    setDelIds(null); setDelReason(''); setSel([]);
    fetchTickets();
  }

  useEffect(() => {
    checkAdminAndFetch();
  }, []);

  async function checkAdminAndFetch() {
    const userRes = await supabase.auth.getUser();
    const user = userRes.data.user;
    if (!user) { window.location.href = '/auth'; return; }

    const adminRes = await supabase
      .from('admins')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!adminRes.data) { window.location.href = '/'; return; }

    fetchTickets();
  }

  async function fetchTickets() {
    const ticketsRes = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });

    setTickets(ticketsRes.data || []);
    setLoading(false);
  }

  async function sendReply(ticketId: string, userId: string) {
    const reply = replyInputs[ticketId];
    if (!reply) return;

    await supabase
      .from('support_tickets')
      .update({ admin_reply: reply, status: 'answered' })
      .eq('id', ticketId);

    await supabase.from('notifications').insert({
      user_id: userId,
      title: 'پاسخ پشتیبانی',
      message: 'تیم ویرا به پیام شما پاسخ داد',
      link: '/support',
    });

    fetchTickets();
  }

  async function closeTicket(ticketId: string) {
    await supabase
      .from('support_tickets')
      .update({ status: 'closed' })
      .eq('id', ticketId);
    fetchTickets();
  }

  const statusLabels: Record<string, { label: string; color: string; bg: string }> = {
    open: { label: 'در انتظار پاسخ', color: '#d97706', bg: '#fef3c7' },
    answered: { label: 'پاسخ داده شده', color: '#065f46', bg: '#d1fae5' },
    closed: { label: 'بسته شده', color: '#6b7280', bg: '#f3f4f6' },
  };

  const visible = filter === 'all' ? tickets : tickets.filter((t) => t.status === filter);

  if (loading) {
    return (
      <main style={{minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center"}}>
        <p style={{color:"#1e3a8a"}}>در حال بارگذاری...</p>
      </main>
    );
  }

  return (
    <main style={{minHeight:"100vh", background:"#f3f4f6", padding:"32px 16px"}} dir="rtl">
      <div style={{maxWidth:"800px", margin:"0 auto"}}>

        <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"24px"}}>
          <h1 style={{fontSize:"22px", fontWeight:"bold", color:"#1e3a8a"}}>پیام‌های پشتیبانی</h1>
          <a href="/admin" style={{color:"#1e3a8a", fontSize:"14px", textDecoration:"none"}}>← بازگشت به پنل اصلی</a>
        </div>

        <div style={{display:"flex", gap:"8px", flexWrap:"wrap", marginBottom:"14px", alignItems:"center"}}>
          {([['all', 'همه'], ['open', 'در انتظار پاسخ'], ['answered', 'پاسخ داده شده'], ['closed', 'بسته شده']] as const).map(([k, label]) => (
            <button key={k} onClick={() => { setFilter(k); setSel([]); }}
              style={{padding:"6px 14px", borderRadius:"999px", border:"1px solid " + (filter === k ? "#1e3a8a" : "#d1d5db"), background: filter === k ? "#1e3a8a" : "white", color: filter === k ? "white" : "#374151", cursor:"pointer", fontSize:"13px"}}>
              {label} ({(k === 'all' ? tickets : tickets.filter(t => t.status === k)).length.toLocaleString('fa-IR')})
            </button>
          ))}
        </div>
        {canDelete && visible.length > 0 && (
          <div style={{display:"flex", gap:"8px", flexWrap:"wrap", alignItems:"center", marginBottom:"14px", background:"white", borderRadius:"10px", padding:"10px 12px"}}>
            <label style={{fontSize:"13px", display:"flex", gap:"6px", alignItems:"center", cursor:"pointer"}}>
              <input type="checkbox" checked={visible.length > 0 && visible.every(t => sel.includes(t.id))}
                onChange={e => setSel(e.target.checked ? visible.map(t => t.id) : [])} />
              انتخاب همه‌ی این فهرست
            </label>
            <button disabled={sel.length === 0} onClick={() => { setDelIds(sel); setDelMsg(''); }}
              style={{background:"#dc2626", color:"white", border:"none", borderRadius:"6px", padding:"6px 14px", fontSize:"13px", cursor:"pointer", opacity: sel.length === 0 ? 0.5 : 1}}>
              حذف انتخاب‌شده‌ها{sel.length > 0 ? ' (' + sel.length.toLocaleString('fa-IR') + ')' : ''}
            </button>
            {tickets.some(t => t.status === 'closed') && (
              <button onClick={() => { setDelIds(tickets.filter(t => t.status === 'closed').map(t => t.id)); setDelMsg(''); }}
                style={{background:"#fee2e2", color:"#991b1b", border:"none", borderRadius:"6px", padding:"6px 14px", fontSize:"13px", cursor:"pointer"}}>
                حذف همه‌ی تیکت‌های بسته‌شده ({tickets.filter(t => t.status === 'closed').length.toLocaleString('fa-IR')})
              </button>
            )}
          </div>
        )}
        {info && <p style={{fontSize:"13px", color:"#065f46", marginBottom:"10px"}}>{info}</p>}

        {visible.length === 0 ? (
          <div style={{background:"white", borderRadius:"12px", padding:"32px", textAlign:"center", color:"#9ca3af"}}>
            هیچ پیامی ثبت نشده
          </div>
        ) : (
          visible.map((t) => {
            const statusInfo = statusLabels[t.status] || statusLabels.open;
            return (
              <div key={t.id} style={{background:"white", borderRadius:"12px", padding:"20px", marginBottom:"16px"}}>

                <div style={{display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"8px", gap:"8px"}}>
                  {canDelete && (
                    <input type="checkbox" aria-label="انتخاب" checked={sel.includes(t.id)}
                      onChange={() => setSel(c => c.includes(t.id) ? c.filter(x => x !== t.id) : [...c, t.id])} />
                  )}
                  <p style={{fontWeight:"bold", flex:1}}>{t.subject}</p>
                  <span style={{background: statusInfo.bg, color: statusInfo.color, fontSize:"12px", padding:"4px 10px", borderRadius:"6px", fontWeight:"bold"}}>
                    {statusInfo.label}
                  </span>
                </div>

                <p style={{color:"#374151", fontSize:"14px", marginBottom:"12px"}}>{t.message}</p>

                {t.admin_reply && (
                  <div style={{background:"#eff6ff", borderRadius:"8px", padding:"12px", marginBottom:"12px"}}>
                    <p style={{fontSize:"12px", color:"#1e3a8a", fontWeight:"bold", marginBottom:"4px"}}>پاسخ ارسال‌شده:</p>
                    <p style={{fontSize:"14px"}}>{t.admin_reply}</p>
                  </div>
                )}

                {canDelete && (
                  <div style={{textAlign:"left", marginBottom: t.status === 'closed' ? 0 : "8px"}}>
                    <button onClick={() => { setDelIds([t.id]); setDelMsg(''); }}
                      style={{background:"#fee2e2", color:"#dc2626", border:"none", borderRadius:"6px", padding:"4px 12px", cursor:"pointer", fontSize:"12px"}}>
                      حذف
                    </button>
                  </div>
                )}

                {t.status !== 'closed' && (
                  <div>
                    <textarea
                      value={replyInputs[t.id] || ''}
                      onChange={(e) => setReplyInputs({ ...replyInputs, [t.id]: e.target.value })}
                      placeholder="پاسخ خود را بنویسید..."
                      rows={2}
                      style={{width:"100%", border:"1px solid #d1d5db", borderRadius:"8px", padding:"8px 10px", boxSizing:"border-box", marginBottom:"8px", fontSize:"13px"}}
                    />
                    <div style={{display:"flex", gap:"8px"}}>
                      <button
                        onClick={() => sendReply(t.id, t.user_id)}
                        style={{background:"#1e3a8a", color:"white", border:"none", borderRadius:"6px", padding:"6px 16px", cursor:"pointer", fontSize:"13px"}}
                      >
                        ارسال پاسخ
                      </button>
                      <button
                        onClick={() => closeTicket(t.id)}
                        style={{background:"#f3f4f6", color:"#6b7280", border:"none", borderRadius:"6px", padding:"6px 16px", cursor:"pointer", fontSize:"13px"}}
                      >
                        بستن تیکت
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

      </div>
      {delIds && (
        <Modal title={delIds.length > 1 ? 'حذف ' + delIds.length.toLocaleString('fa-IR') + ' تیکت' : 'حذف تیکت'} onClose={() => !delBusy && setDelIds(null)} width={480}>
          <div style={{ background: '#fee2e2', color: '#991b1b', borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 1.9 }}>
            حذف تیکت برگشت‌پذیر نیست؛ ولی قبل از حذف، یک نسخه‌ی کامل در «تاریخچه تغییرات» ثبت می‌شود.
          </div>
          <Field label="دلیل حذف *"><textarea rows={3} value={delReason} onChange={e => { setDelReason(e.target.value); setDelMsg(''); }} style={inputStyle} /></Field>
          {delMsg && <p style={{ color: '#dc2626', fontSize: 13, marginTop: 10 }}>{delMsg}</p>}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button onClick={() => setDelIds(null)} disabled={delBusy} style={{ background: '#e5e7eb', color: '#374151', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, cursor: 'pointer' }}>انصراف</button>
            <button onClick={confirmDelete} disabled={delBusy} style={{ background: '#dc2626', color: 'white', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, cursor: 'pointer', opacity: delBusy ? 0.6 : 1 }}>{delBusy ? 'در حال حذف...' : 'حذف'}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}