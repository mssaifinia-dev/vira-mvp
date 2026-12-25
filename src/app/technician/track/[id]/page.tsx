'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { strings } from '@/lib/strings';
import ZoomableImage from '@/components/ZoomableImage';
import { useGatewayChoice } from '@/components/GatewayPicker';
import { usePublicSetting } from '@/lib/publicSettings';

type Request = {
  id: string;
  issue_type: string;
  description: string;
  address: string;
  status: string;
  eta_minutes: number | null;
  technician_id: string | null;
};

type Technician = {
  full_name: string;
  phone: string;
  photo_url: string | null;
};

type Invoice = {
  id: string;
  total_amount: number;
  payment_status: string;
  rating: number | null;
  feedback: string | null;
  status?: string;
};

export default function TrackRequest() {
  const { id } = useParams();
  const [request, setRequest] = useState<Request | null>(null);
  const [technician, setTechnician] = useState<Technician | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const gatewayChoice = useGatewayChoice('invoice');
  const ratingMax = usePublicSetting('rating_max', 5);
  const starList = Array.from({ length: Math.max(ratingMax, 1) }, function(_, i) { return i + 1; });
  const [payNotice, setPayNotice] = useState('');
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    // پیام بازگشت از درگاه پرداخت
    const pm = new URLSearchParams(window.location.search).get('payment');
    if (pm === 'pending') setPayNotice('وضعیت پرداخت هنوز از درگاه مشخص نشده است. اگر مبلغ از حسابتان کسر شده، تا چند دقیقه‌ی دیگر این صفحه به‌روز می‌شود؛ تا آن موقع دوباره پرداخت نکنید.');
    else if (pm === 'failed') setPayNotice('پرداخت انجام نشد یا لغو شد. می‌توانید دوباره تلاش کنید.');
  }, []);

  useEffect(() => {
    fetchRequest();
    const interval = setInterval(fetchRequest, 5000);
    return () => clearInterval(interval);
  }, [id]);

  async function fetchRequest() {
    const res1 = await supabase.from('service_requests').select('*').eq('id', id).single();
    const data = res1.data;
    setRequest(data);

    if (data && data.technician_id) {
      const info = await supabase.rpc('request_technician_info', { p_request: id });
      if (!info.error) {
        setTechnician(info.data && info.data.length > 0 ? info.data[0] : null);
      } else {
        const res2 = await supabase.from('technicians').select('full_name, phone, photo_url').eq('id', data.technician_id).single();
        setTechnician(res2.data);
      }
    }

    if (data && data.status === 'completed') {
      const res3 = await supabase.from('invoices').select('id, total_amount, payment_status, rating, feedback, status').eq('request_id', id).maybeSingle();
      setInvoice(res3.data);
    }

    setLoading(false);
  }

  async function handleApprove() {
    if (!invoice) return;
    setPaying(true);
    const res = await supabase.rpc('customer_approve_invoice', { p_invoice: invoice.id });
    setPaying(false);
    if (res.error) { alert(res.error.message); return; }
    fetchRequest();
  }

  async function handleOnlinePay() {
    if (!invoice) return;
    setPaying(true);
    const sess = await supabase.auth.getSession();
    try {
      const res = await fetch('/api/payment/invoice/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sess.data.session?.access_token || '') },
        body: JSON.stringify({ invoiceId: invoice.id, gateway: gatewayChoice.selected || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) { alert(json.error || 'اتصال به درگاه ناموفق بود'); setPaying(false); return; }
      window.location.href = json.url;
    } catch {
      alert('ارتباط با درگاه برقرار نشد');
      setPaying(false);
    }
  }

  async function handlePayment() {
    if (!invoice) return;
    setPaying(true);
    const res = await supabase.rpc('customer_report_payment', { p_invoice: invoice.id });
    setPaying(false);
    if (res.error) { alert(res.error.message); return; }
    fetchRequest();
  }

  async function handleSubmitReview() {
    if (!invoice || rating === 0) return;
    setSubmittingReview(true);
    const res = await supabase.rpc('customer_rate_invoice', { p_invoice: invoice.id, p_rating: rating, p_feedback: feedback });
    setSubmittingReview(false);
    if (res.error) { alert(res.error.message); return; }
    fetchRequest();
  }

  const statusLabels: Record<string, string> = {
    pending: strings.status_pending,
    assigned: 'ارجاع‌شده',
    accepted: strings.status_accepted,
    in_progress: strings.status_in_progress,
    completed: strings.status_completed,
    cancelled: strings.status_cancelled,
  };

  if (loading) {
    return (
      <main style={{minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center"}}>
        <p style={{color:"#1e3a8a"}}>{strings.loading}</p>
      </main>
    );
  }

  if (!request) {
    return (
      <main style={{minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center"}}>
        <p style={{color:"#dc2626"}}>{strings.not_found}</p>
      </main>
    );
  }

  const showInvoiceBlock = request.status === 'completed' && invoice !== null;
  const isPaid = invoice !== null && invoice.payment_status === 'paid';
  const hasRating = invoice !== null && invoice.rating !== null && invoice.rating > 0;

  return (
    <main style={{minHeight:"100vh", background:"#f3f4f6", padding:"32px 16px"}} dir="rtl">
      {payNotice && (
        <div style={{maxWidth:"640px", margin:"0 auto 16px", background:"#fef3c7", color:"#92400e", borderRadius:"12px", padding:"12px 16px", fontSize:"14px", lineHeight:1.9}}>{payNotice}</div>
      )}
      <div style={{maxWidth:"500px", margin:"0 auto"}}>

        <h1 style={{fontSize:"22px", fontWeight:"bold", color:"#1e3a8a", textAlign:"center", marginBottom:"24px"}}>
          {strings.track_title}
        </h1>

        <div style={{background:"white", borderRadius:"16px", padding:"24px", textAlign:"center", marginBottom:"16px"}}>
          <p style={{fontSize:"18px", fontWeight:"bold", color:"#111827"}}>
            {statusLabels[request.status] || request.status}
          </p>

          {request.status === 'pending' ? (
            <p style={{color:"#6b7280", fontSize:"14px", marginTop:"8px"}}>
              {strings.finding_technician}
            </p>
          ) : null}

          {technician !== null ? (
            <div style={{marginTop:"16px", background:"#f0f9ff", borderRadius:"14px", padding:"20px", textAlign:"center"}}>
              {technician.photo_url ? (
                <div style={{display:"flex", justifyContent:"center", marginBottom:"16px"}}>
                  <ZoomableImage
                    src={technician.photo_url}
                    alt={technician.full_name}
                    size={180}
                    borderColor="#1e3a8a"
                    borderWidth={4}
                  />
                </div>
              ) : (
                <div style={{width:"180px", height:"180px", borderRadius:"50%", background:"#d1d5db", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"72px", margin:"0 auto 16px"}}>👤</div>
              )}
              <p style={{fontWeight:"bold", fontSize:"20px"}}>{technician.full_name}</p>
              <p style={{color:"#6b7280", fontSize:"16px", marginTop:"6px"}}>📞 {technician.phone}</p>
              {request.eta_minutes ? (
                <p style={{color:"#16a34a", fontSize:"16px", marginTop:"8px", fontWeight:"bold"}}>
                  ⏱ {strings.eta_label}: {request.eta_minutes} {strings.minutes_label}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div style={{background:"white", borderRadius:"16px", padding:"20px", marginBottom:"16px"}}>
          <p style={{color:"#6b7280", fontSize:"13px", marginBottom:"4px"}}>{strings.desc_label}</p>
          <p style={{fontWeight:"bold", marginBottom:"12px"}}>{request.description}</p>
          <p style={{color:"#6b7280", fontSize:"13px", marginBottom:"4px"}}>{strings.address_label}</p>
          <p style={{fontWeight:"bold"}}>{request.address}</p>
        </div>

        {showInvoiceBlock ? (
          <div style={{background:"white", borderRadius:"16px", padding:"20px", marginBottom:"16px"}}>
            <p style={{fontWeight:"bold", marginBottom:"12px", color:"#1e3a8a"}}>{strings.invoice_title}</p>
            <div style={{display:"flex", justifyContent:"space-between", marginBottom:"16px"}}>
              <span style={{color:"#6b7280"}}>{strings.total_with_tax}:</span>
              <span style={{fontWeight:"bold", fontSize:"18px", color:"#1e3a8a"}}>
                {invoice ? invoice.total_amount.toLocaleString('fa-IR') : ''} {strings.toman}
              </span>
            </div>

            <button
              onClick={function() { window.location.href = '/technician/invoice/' + request.id; }}
              style={{width:"100%", background:"#f3f4f6", color:"#1e3a8a", padding:"10px", borderRadius:"10px", border:"none", cursor:"pointer", fontWeight:"bold", marginBottom:"10px"}}
            >
              {strings.invoice_details_btn}
            </button>

            {invoice && invoice.status === 'issued' && !isPaid ? (
              <button
                onClick={handleApprove}
                disabled={paying}
                style={{width:"100%", background:"#1e3a8a", color:"white", padding:"14px", borderRadius:"10px", border:"none", cursor:"pointer", fontWeight:"bold", fontSize:"16px", opacity: paying ? 0.6 : 1}}
              >
                {paying ? '...' : 'تأیید فاکتور'}
              </button>
            ) : isPaid ? (
              <div style={{background:"#d1fae5", color:"#065f46", padding:"12px", borderRadius:"10px", textAlign:"center", fontWeight:"bold"}}>
                {strings.paid_label}
              </div>
            ) : (
              <>
              {gatewayChoice.node}
              <button
                onClick={handleOnlinePay}
                disabled={paying}
                style={{width:"100%", background:"#1e3a8a", color:"white", padding:"14px", borderRadius:"10px", border:"none", cursor:"pointer", fontWeight:"bold", fontSize:"16px", opacity: paying ? 0.6 : 1, marginBottom:"8px"}}
              >
                {paying ? '...' : 'پرداخت آنلاین (درگاه امن)'}
              </button>
              <button
                onClick={handlePayment}
                disabled={paying}
                style={{width:"100%", background:"#16a34a", color:"white", padding:"14px", borderRadius:"10px", border:"none", cursor:"pointer", fontWeight:"bold", fontSize:"16px", opacity: paying ? 0.5 : 1}}
              >
                {paying ? '...' : strings.confirm_payment_btn}
              </button>
              <p style={{fontSize:"12px", color:"#6b7280", marginTop:"8px", lineHeight:1.8}}>اگر پرداخت را به‌صورت نقدی انجام داده‌اید، دکمه‌ی دوم را بزنید؛ پرداخت پس از بررسی مدیر مالی تأیید می‌شود.</p>
              </>
            )}
          </div>
        ) : null}

        {showInvoiceBlock && isPaid ? (
          <div style={{background:"white", borderRadius:"16px", padding:"20px"}}>

            {hasRating ? (
              <div style={{textAlign:"center"}}>
                <p style={{fontWeight:"bold", color:"#16a34a"}}>{strings.thanks_feedback}</p>
                <div style={{marginTop:"8px", fontSize:"24px"}}>
                  {starList.map(function(n) {
                    const filled = invoice && invoice.rating !== null && n <= invoice.rating;
                    return (
                      <span key={n} style={{color: filled ? "#f59e0b" : "#d1d5db"}}>★</span>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <p style={{fontWeight:"bold", marginBottom:"12px", color:"#1e3a8a"}}>
                  {strings.rate_service}
                </p>

                <div style={{display:"flex", justifyContent:"center", gap:"8px", marginBottom:"16px", fontSize:"32px"}}>
                  {starList.map(function(n) {
                    return (
                      <span
                        key={n}
                        onClick={function() { setRating(n); }}
                        style={{cursor:"pointer", color: n <= rating ? "#f59e0b" : "#d1d5db"}}
                      >
                        ★
                      </span>
                    );
                  })}
                </div>

                <textarea
                  value={feedback}
                  onChange={function(e) { setFeedback(e.target.value); }}
                  placeholder={strings.feedback_placeholder}
                  rows={3}
                  style={{width:"100%", border:"1px solid #d1d5db", borderRadius:"8px", padding:"10px", boxSizing:"border-box", marginBottom:"16px"}}
                />

                <button
                  onClick={handleSubmitReview}
                  disabled={rating === 0 || submittingReview}
                  style={{width:"100%", background: rating === 0 ? "#9ca3af" : "#1e3a8a", color:"white", padding:"14px", borderRadius:"10px", border:"none", cursor: rating === 0 ? "not-allowed" : "pointer", fontWeight:"bold", fontSize:"16px"}}
                >
                  {submittingReview ? '...' : strings.submit_review_btn}
                </button>
              </div>
            )}
          </div>
        ) : null}

      </div>
    </main>
  );
}
