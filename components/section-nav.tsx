const ITEMS = [
  { id: "summary", label: "Конспект" },
  { id: "explain", label: "Объяснение" },
  { id: "quiz", label: "Тест" },
  { id: "exam", label: "Экзамен" },
  { id: "cards", label: "Карточки" },
  { id: "ai", label: "ИИ" },
  { id: "chat", label: "Вопросы" },
];

export default function SectionNav() {
  return (
    <nav
      aria-label="Разделы"
      className="sticky top-2 z-20 -mx-1 overflow-x-auto rounded-full border-2 border-emerald-100 bg-white/90 px-2 py-1.5 shadow-sm backdrop-blur"
    >
      <ul className="flex min-w-max gap-1">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="block rounded-full px-3 py-1 text-sm font-bold text-emerald-800 transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
