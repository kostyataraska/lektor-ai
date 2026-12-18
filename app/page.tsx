import FileUploader from "@/components/file-uploader";

const FEATURES = [
  { icon: "📝", label: "Краткие и подробные конспекты" },
  { icon: "💡", label: "Объяснение простым языком" },
  { icon: "📄", label: "PDF, DOCX, TXT и фото" },
];

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-linear-to-b from-emerald-50 via-white to-white px-4 py-12 sm:px-6 sm:py-16">
      {/* Декоративные пятна: чисто визуальные, скринридер их пропускает */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-200/50 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-24 h-64 w-64 rounded-full bg-amber-200/60 blur-3xl"
      />

      <div className="relative mx-auto flex max-w-4xl flex-col items-center">
        <header className="mb-10 text-center sm:mb-12">
          <div className="mb-5 inline-block rounded-full bg-amber-100 px-4 py-1.5 text-sm font-bold text-amber-900">
            🎓 Помощник для учёбы
          </div>

          <h1 className="mb-4 text-5xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
            Лектор{" "}
            <span className="rounded-2xl bg-amber-300 px-3 py-0.5 text-black">
              AI
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-lg leading-8 text-slate-600">
            Загружай лекции, получай конспекты и разбирайся даже в самых
            сложных темах.
          </p>

          <ul className="mt-6 flex flex-wrap justify-center gap-2">
            {FEATURES.map((feature) => (
              <li
                key={feature.label}
                className="rounded-full border-2 border-emerald-100 bg-white px-4 py-1.5 text-sm font-semibold text-emerald-800"
              >
                <span aria-hidden="true">{feature.icon} </span>
                {feature.label}
              </li>
            ))}
          </ul>
        </header>

        <FileUploader />

        <footer className="mt-16 text-center text-sm font-medium text-slate-500">
          Лектор AI — учись эффективнее 🌱
        </footer>
      </div>
    </main>
  );
}
