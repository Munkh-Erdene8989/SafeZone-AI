import Link from "next/link";
import { PageMotion } from "@/components/motion";
import { SafetyFeatureIcon, SafetyHeroArt } from "@/components/safety-art";
import { SignGallery } from "@/components/sign-gallery";
import { Logo } from "@/components/ui";

const steps = [
  {
    kind: "ppe" as const,
    title: "Зургаа илгээнэ",
    text: "Тоног төхөөрөмж, орчин, хамгаалах хэрэгслийн зургаа утсаараа аваад илгээнэ.",
  },
  {
    kind: "scan" as const,
    title: "Систем шалгана",
    text: "Илгээсэн зургаас оноо, од, эрсдэл, зөвлөгөөний ноорог гарна.",
  },
  {
    kind: "review" as const,
    title: "Мэргэжилтэн батална",
    text: "Зөвлөгөө танд очихын өмнө мэргэжилтэн сонгож, засаж, шаардлагатай бол нэмнэ.",
  },
];

export default function HomePage() {
  return (
    <PageMotion className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6">
      <header data-animate="rise" className="flex items-center justify-between gap-3">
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

      <main className="grid flex-1 items-center gap-10 py-12 md:grid-cols-[1.1fr_0.9fr]">
        <section>
          <p data-animate="rise" className="text-sm font-semibold tracking-[0.2em] text-accent">
            ХӨДӨЛМӨРИЙН АЮУЛГҮЙ БАЙДАЛ
          </p>
          <h1 data-animate="rise" className="mt-4 max-w-3xl text-4xl font-semibold leading-tight md:text-6xl">
            Ажлын байрны зургаа илгээгээд, ХАБ зөвлөгөө аваарай
          </h1>
          <p data-animate="rise" className="mt-5 max-w-2xl text-lg text-muted">
            Зургаа илгээхэд SafeWork ажлын байрны эрсдэлийг шалгана. Хариу ирэхээс өмнө мэргэжилтэн дахин нягтална.
          </p>
          <div data-animate="rise" className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink">
              Шалгалт эхлүүлэх
            </Link>
            <a href="#how" className="rounded-2xl border border-line px-5 py-3 text-sm font-semibold">
              Хэрхэн ажилладаг вэ
            </a>
            <a href="#signs" className="rounded-2xl border border-line px-5 py-3 text-sm font-semibold">
              Эрсдэлийн тэмдэг
            </a>
          </div>
        </section>
        <div data-animate="rise">
          <SafetyHeroArt />
        </div>
      </main>

      <section id="how" className="grid gap-4 pb-10 md:grid-cols-3">
        {steps.map((step, index) => (
          <article key={step.title} data-animate="card" className="rounded-3xl border border-line bg-elevated p-5">
            <div className="flex items-center justify-between">
              <SafetyFeatureIcon kind={step.kind} />
              <p className="text-sm text-accent">0{index + 1}</p>
            </div>
            <h2 className="mt-4 text-xl font-semibold">{step.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">{step.text}</p>
          </article>
        ))}
      </section>

      <SignGallery />
    </PageMotion>
  );
}
