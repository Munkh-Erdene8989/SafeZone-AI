import Link from "next/link";
import { Logo } from "@/components/ui";

const steps = [
  { title: "Зургаа илгээнэ", text: "Тоног төхөөрөмж, орчин, хамгаалах хэрэгслийн зургаа утсаараа аваад илгээнэ." },
  { title: "Систем шалгана", text: "Илгээсэн зургаас оноо, эрсдэл, зөвлөгөөний ноорог гарна." },
  { title: "Мэргэжилтэн батална", text: "Зөвлөгөө танд очихын өмнө мэргэжилтэн сонгож, засаж, шаардлагатай бол нэмнэ." },
];

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <Link href="/login/admin" className="rounded-2xl border border-line px-4 py-3 text-sm font-semibold">
            Админ
          </Link>
          <Link href="/login" className="rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-accent-ink">
            Нэвтрэх
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col justify-center py-16">
        <p className="text-sm font-semibold tracking-[0.2em] text-accent">ХӨДӨЛМӨРИЙН АЮУЛГҮЙ БАЙДАЛ</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight md:text-6xl">
          Ажлын байрны зургаа илгээгээд, ХАБ зөвлөгөө аваарай
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Зургаа илгээхэд SafeWork ажлын байрны эрсдэлийг шалгана. Хариу ирэхээс өмнө мэргэжилтэн дахин нягтална.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink">
            Шалгалт эхлүүлэх
          </Link>
          <a href="#how" className="rounded-2xl border border-line px-5 py-3 text-sm font-semibold">
            Хэрхэн ажилладаг вэ
          </a>
        </div>

        <section id="how" className="mt-16 grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <article key={step.title} className="rounded-3xl border border-line bg-elevated p-5">
              <p className="text-sm text-accent">0{index + 1}</p>
              <h2 className="mt-3 text-xl font-semibold">{step.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
