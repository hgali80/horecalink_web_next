"use client";

import Link from "next/link";
import {
  Boxes,
  Package,
  ShieldCheck,
  FileText,
  FileSpreadsheet,
  Mail,
  LayoutTemplate,
  Images,
  ClipboardList,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useNewQuoteCount from "../../hooks/useNewQuoteCount";
import VisitorAnalyticsCard from "../../components/VisitorAnalyticsCard";

export default function SalesStockDashboard() {
  const { user, loading } = useAuth();

  const newQuoteCount = useNewQuoteCount(user?.uid);

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="text-sm text-slate-500">Yükleniyor...</div>
      </div>
    );
  }

  const isSuperAdmin = user?.role === "super_admin";
  const canUseImport = user?.role === "super_admin" || user?.role === "admin";

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold text-gray-900">Yönetim Paneli</h1>

        {user ? (
          <div className="text-sm text-slate-600">
            Aktif kullanıcı: <span className="font-semibold">{user.fullName || user.email || "Yetkili Kullanıcı"}</span> · Rol: <span className="font-semibold">{user.role || "tanımsız"}</span>
          </div>
        ) : null}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-gray-800">Yönetim</h2>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-6">
          <VisitorAnalyticsCard />
          {canUseImport && <DashboardCard title="Yayın Merkezi" desc="Web, WhatsApp, Instagram ve Facebook yayınlarını planla" href="/admin/social" color="purple" icon={<Images />} />}
          <DashboardCard title="Müşteri Takibi" desc="Bugünkü, geciken ve planlı müşteri takiplerini yönet" href="/satissitok/admin/crm" color="blue" icon={<ClipboardList />} />
          <DashboardCard title="Bayram ve Özel Günler" desc="Bayram kutlamalarını önizle, aktif veya pasif et" href="/satissitok/admin/celebrations" color="blue" icon={<Images />} />
          <DashboardCard
            title="Ana Kategori Görselleri"
            desc="Kategori kartlarının görsellerini yükle, değiştir ve kaldır"
            href="/satissitok/admin/category-images"
            color="green"
            icon={<Images />}
          />
          <DashboardCard
            title="Ana Sayfa Görsel Şeridi"
            desc="Görselleri, sıralamayı ve otomatik geçiş süresini düzenle"
            href="/satissitok/admin/home-banner"
            color="blue"
            icon={<Images />}
          />

          <DashboardCard
            title="ERP Modülü"
            desc="Yeni satış, satın alma, stok, cari, finans ve rapor yapısına tek yerden gir"
            href="/satissitok/admin/erp"
            color="green"
            icon={<Boxes />}
          />

          <DashboardCard
            title="Teklifler - Webden Gelen"
            desc="Gelen teklif taleplerini görüntüle ve yönet"
            href="/satissitok/admin/quotes"
            badgeCount={newQuoteCount}
            color="orange"
            icon={<FileText />}
          />

          <DashboardCard
            title="Teklif Oluştur"
            desc="Admin tarafında yeni ticari teklif hazırla"
            href="/satissitok/admin/commercial-offers"
            color="blue"
            icon={<FileText />}
          />

          <DashboardCard
            title="Ürün Fiyat Sunumları"
            desc="Fotoğraflı ve sade ürün fiyat listeleri hazırla"
            href="/satissitok/admin/product-presentations"
            color="purple"
            icon={<Images />}
          />

          <DashboardCard
            title="Spisok Tovar"
            desc="Müşteriye özel miktarlı ve toplamlı ürün listesi hazırla"
            href="/satissitok/admin/product-lists"
            color="green"
            icon={<ClipboardList />}
          />

          <DashboardCard
            title="Mesajlar"
            desc="İletişim formundan gelen mesajları oku"
            href="/satissitok/admin/contact-messages"
            color="blue"
            icon={<Mail />}
          />

          <DashboardCard
            title="WhatsApp Mesajları"
            desc="WhatsApp üzerinden gelen müşteri mesajlarını oku"
            href="/admin/whatsapp"
            color="green"
            icon={<Mail />}
          />

          <DashboardCard
            title="Ürünler"
            desc="Ürün listesi, yeni ürün oluştur, düzenle"
            href="/satissitok/admin/products"
            color="purple"
            icon={<Package />}
          />

          <DashboardCard
            title="Kullanım Alanları"
            desc="Alan oluştur, görsel ekle, ürünleri ata"
            href="/satissitok/admin/usage-areas"
            color="orange"
            icon={<LayoutTemplate />}
          />

          {canUseImport ? (
            <DashboardCard
              title="Excel Import"
              desc="Excel dosyasından products koleksiyonunu toplu senkronize et"
              href="/satissitok/admin/import"
              color="blue"
              icon={<FileSpreadsheet />}
            />
          ) : null}

          {isSuperAdmin ? (
            <DashboardCard
              title="Yetkili Yönetimi"
              desc="Yeni yetkili ekle ve iç kullanıcıları yönet"
              href="/satissitok/admin/users"
              color="red"
              icon={<ShieldCheck />}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}

function DashboardCard({ title, desc, href, icon, color, badgeCount = 0 }) {
  const colors = {
    green: "border-green-300 hover:border-green-500 text-green-700",
    blue: "border-blue-300 hover:border-blue-500 text-blue-700",
    purple: "border-purple-300 hover:border-purple-500 text-purple-700",
    gray: "border-gray-300 hover:border-gray-500 text-gray-700",
    orange: "border-orange-300 hover:border-orange-500 text-orange-700",
    red: "border-red-300 hover:border-red-500 text-red-700",
  };

  return (
    <Link
      href={href}
      className={`flex transform flex-col gap-2 rounded-xl border bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${colors[color]}`}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-50">{icon}</div>
      <div className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        {title}
        {badgeCount > 0 && (
          <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">
            {badgeCount} yeni
          </span>
        )}
      </div>
      <div className="text-sm text-gray-600">{desc}</div>
    </Link>
  );
}
