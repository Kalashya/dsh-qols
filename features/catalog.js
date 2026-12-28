/** Browser-safe feature list. The host serves it to the client at /api/dsh-qols/catalog. */
export const catalog = [
  {
    id: 'usage',
    title: { en: 'Usage', ru: 'Расходы' },
    description: {
      en: 'One card for spending: today cost and tokens, wallet balances, a full-day peak timeline, the current session cost in the sidebar footer, and a per-turn cost line under every finished answer.',
      ru: 'Одна карточка расходов: стоимость и токены за сегодня, баланс кошелька, полоса пика на весь день, стоимость текущей сессии в футере сайдбара и строка стоимости под каждым завершённым ответом.',
    },
  },
  {
    id: 'studio',
    title: { en: 'Prompt Studio', ru: 'Prompt Studio' },
    description: {
      en: 'Creates and edits DSH skills, slash commands and always-apply rules as plain files: one global root in the DSH home and one per project. Agent presets are included, and every section can start from a chat interview.',
      ru: 'Создаёт и редактирует навыки, слэш-команды и always-apply правила DSH обычными файлами: глобальный корень в DSH home и отдельный на проект. Пресеты агентов тоже здесь; каждую секцию можно начать с интервью в чате.',
    },
  },
  {
    id: 'liked',
    title: { en: 'Liked plugins', ru: 'Любимые плагины' },
    description: {
      en: 'A curated list of compatible plugins that installs, updates, toggles and removes them directly through the DSH plugin manager, without depending on DSH Market.',
      ru: 'Курируемый список совместимых плагинов: установка, обновление, включение и удаление напрямую через менеджер плагинов DSH, без зависимости от DSH Market.',
    },
  },
]
