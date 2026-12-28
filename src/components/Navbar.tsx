"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fetchSiteTexts } from "@/lib/siteTexts";
import { DEFAULT_NAV, parseNav, visibleNav, type NavItem } from "@/lib/navMenu";
import { fetchMyPerms } from "@/lib/useMyPerms";
import { can, type MyPerms } from "@/lib/permissions";
import { positionLabels } from "@/lib/roleLabels";

export default function Navbar() {
  const [user, setUser] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSeller, setIsSeller] = useState(false);
  const [isTechnician, setIsTechnician] = useState(false);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [myPerms, setMyPerms] = useState<MyPerms | null>(null);
  const [supCenters, setSupCenters] = useState(0);
  const [regionalMin, setRegionalMin] = useState(2);
  const [adminTitle, setAdminTitle] = useState('');
  const [navItems, setNavItems] = useState<NavItem[]>(DEFAULT_NAV);

  useEffect(() => {
    checkUser();
    // منوی بالای سایت را ادمین از /admin/menu تنظیم می‌کند
    fetchSiteTexts(supabase).then((m) => {
      const custom = parseNav(m['nav.items']);
      if (custom) setNavItems(custom);
    });
  }, []);

  async function checkUser() {
    const userRes = await supabase.auth.getUser();
    const currentUser = userRes.data.user;
    setUser(currentUser);

    if (!currentUser) return;

    // دسترسی دقیق مدیر (ادمین اصلی یا فقط چند بخش مشخص) برای نمایش «سمت» و فقط لینک‌های لازم
    const pr = await fetchMyPerms();
    setMyPerms(pr);
    if (pr.admin) {
      setIsAdmin(true);
      const tr = await supabase.from('admins').select('title').eq('user_id', currentUser.id).maybeSingle();   // ستون title بعد از SQL 43؛ تا آن موقع خطا نادیده گرفته می‌شود
      if (!tr.error && tr.data && (tr.data as any).title) setAdminTitle(String((tr.data as any).title));
    }

    const sellerRes = await supabase
      .from('sellers')
      .select('id')
      .eq('user_id', currentUser.id)
      .is('deleted_at', null)   // بایگانی‌شده دیگر سمت حساب نیست
      .maybeSingle();
    if (sellerRes.data) setIsSeller(true);

    const techRes = await supabase
      .from('technicians')
      .select('id')
      .eq('user_id', currentUser.id)
      .is('deleted_at', null)   // بایگانی‌شده دیگر سمت حساب نیست
      .maybeSingle();
    if (techRes.data) setIsTechnician(true);

    const supRes = await supabase
      .from('center_supervisors')
      .select('center_id')
      .eq('user_id', currentUser.id);
    if (supRes.data && supRes.data.length > 0) {
      setIsSupervisor(true);
      setSupCenters(new Set(supRes.data.map((x: any) => x.center_id)).size);
      const gp = await supabase.rpc('get_public_settings', { p_keys: ['supervisor_regional_min_centers'] });
      const n = Number(String((gp.data as any)?.supervisor_regional_min_centers ?? '').replace(/"/g, ''));
      if (!gp.error && Number.isFinite(n) && n >= 1) setRegionalMin(Math.round(n));
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  function getDisplayIdentity(email: string) {
    if (!email) return '';
    const match = email.match(/^vira(09[0-9]{9})@gmail\.com$/);
    if (match) {
      return match[1];
    }
    return email;
  }

  const positions = positionLabels({ perms: myPerms, isSeller, isTechnician, supervisorCenters: supCenters, regionalMin, title: adminTitle });
  const canFulfillment = can(myPerms, 'fulfillment', 'view') || can(myPerms, 'orders', 'view');

  const tabStyle = {
    color: "white",
    textDecoration: "none",
    fontSize: "14px",
    padding: "8px 16px",
    borderRadius: "8px",
    background: "rgba(255,255,255,0.14)",
    backdropFilter: "blur(6px)",
    WebkitBackdropFilter: "blur(6px)",
    border: "1px solid rgba(255,255,255,0.35)",
    whiteSpace: "nowrap" as const,
    display: "inline-block",
    fontWeight: "600" as const,
  };

  return (
    <nav style={{backgroundColor: "#1e3a8a", padding: "16px 24px"}} dir="rtl">
      <div style={{maxWidth: "1200px", margin: "0 auto"}}>

        <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px"}}>

          <div style={{display:"flex", alignItems:"center", gap:"14px", flexWrap:"wrap"}}>
            <Link href="/" style={{color: "white", fontWeight: "bold", fontSize: "18px", textDecoration: "none", display: "flex", alignItems: "center", gap: "6px"}}>
              <span>🏠</span>
              <span>ویرا</span>
            </Link>

            {user ? (
              <div style={{display:"flex", alignItems:"center", gap:"6px", background:"rgba(255,255,255,0.08)", borderRadius:"20px", padding:"4px 12px"}}>
                <span style={{fontSize:"15px", color:"rgba(255,255,255,0.6)"}}>{getDisplayIdentity(user.email)}</span>
                {positions.map((pl) => (
                  <span key={pl} style={{fontSize:"13px", color:"#1e3a8a", background: pl === 'مشتری' ? "#e5e7eb" : "#fbbf24", borderRadius:"10px", padding:"2px 8px", fontWeight:"bold"}}>
                    {pl}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div style={{display: "flex", flexDirection: "column", alignItems: "center", gap: "4px"}}>
            <div style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "rgba(229, 231, 235, 0.9)",
              boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>
              <Image
                src="/icons/navbar-logo.png"
                alt="ویرا"
                width={40}
                height={40}
                style={{objectFit: "contain"}}
                priority
              />
            </div>
            <Link href="/about" style={{
              color: "rgba(255,255,255,0.85)",
              fontSize: "12px",
              textDecoration: "none",
              background: "rgba(255,255,255,0.1)",
              padding: "2px 10px",
              borderRadius: "10px",
              whiteSpace: "nowrap",
            }}>
              درباره ما
            </Link>
          </div>

        </div>

                  <div style={{display: "flex", justifyContent: "flex-start", gap: "10px", flexWrap: "wrap", alignItems: "center"}}>

          {user ? (
            <button
              onClick={handleLogout}
              style={{background: "#dc2626", color: "white", border: "1px solid #dc2626", borderRadius: "8px", padding: "8px 16px", cursor: "pointer", fontSize: "14px"}}
            >
              خروج
            </button>
          ) : (
            <Link
              href="/auth"
              style={{background: "#16a34a", color: "white", borderRadius: "8px", padding: "8px 16px", textDecoration: "none", fontWeight: "bold", fontSize: "14px", border: "1px solid #16a34a"}}
            >
              ورود
            </Link>
          )}

          {visibleNav(navItems, { user: !!user, isTechnician, isSeller, isSupervisor, isAdmin, canFulfillment }).map((it) => (
            <Link key={it.id + it.href} href={it.href} style={it.href === '/notifications' ? { ...tabStyle, position: "relative" } : tabStyle}>{it.label}</Link>
          ))}

        </div>
      </div>
    </nav>
  );
}
