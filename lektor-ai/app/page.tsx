
import FileUploader from "@/components/file-uploader";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16">
      <div className="mx-auto flex max-w-4xl flex-col items-center">
        <header className="mb-12 text-center">
          <div className="mb-4 text-sm font-semibold uppercase tracking-widest text-blue-600">
            AI Learning Assistant
          </div>

          <h1 className="mb-4 text-5xl font-bold tracking-tight text-slate-900">
            Лектор AI
          </h1>

          <p className="max-w-2xl text-lg leading-8 text-slate-600">
            Твой интеллектуальный помощник для учёбы.
            Загружай лекции, получай конспекты и разбирайся
            даже в самых сложных темах.
          </p>
        </header>

        <FileUploader />

        <footer className="mt-16 text-center text-sm text-slate-400">
          Лектор AI — учись эффективнее
        </footer>
      </div>
    </main>
  );
}
