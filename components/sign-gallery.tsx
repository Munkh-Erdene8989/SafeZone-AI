import { LEVELS, SIGNS, signSrc } from "@/lib/risk-icons";

export function SignGallery() {
  return (
    <section id="signs" className="pb-12">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold tracking-[0.18em] text-accent">ЭРСДЭЛИЙН ТАНИХ ТЭМДЭГ</p>
          <h2 className="mt-2 text-2xl font-semibold">Аюулыг тэмдгээр нь шууд танина</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map((level) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={level.id} src={`/signs/${level.svg}`} alt={level.name_mn} className="h-8 w-auto" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {SIGNS.map((sign) => (
          <figure key={sign.id} data-animate="card" className="rounded-3xl border border-line bg-elevated p-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={signSrc(sign)} alt={sign.name_mn} className="mx-auto h-24 w-24" />
            <figcaption className="mt-3">
              <b className="block text-sm">{sign.name_mn}</b>
              <span className="mt-1 block text-xs text-muted">{sign.app_category}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
