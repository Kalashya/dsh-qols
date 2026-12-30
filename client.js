/**
 * QoLs client: the settings section, the sidebar Prompt Studio row, the
 * Prompt Studio overlay, the single Usage settings card, the usage footer card
 * and the per-turn cost line.
 *
 * This file is a classic script evaluated by the plugin loader; all state is
 * fetched from the host routes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-qols',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const DIAG_ROUTE = '/api/dsh-qols/diagnostics'
    const USAGE_STATUS = '/api/dsh-qols/usage/status'
    const USAGE_TURN = '/api/dsh-qols/usage/turn'
    const USAGE_CONFIG = '/api/dsh-qols/usage/config'
    
    /**
     * Settings live in one client module, so the card does not have to wait for
     * its next 5 s poll after a switch click. The settings panel publishes the
     * saved config and every mounted card folds it into its own state at once.
     */
    const usageSettingsListeners = new Set()
    function subscribeUsageSettings(listener) {
      usageSettingsListeners.add(listener)
      return () => { usageSettingsListeners.delete(listener) }
    }
    function publishUsageSettings(settings) {
      for (const listener of usageSettingsListeners) listener(settings)
    }
    const STUDIO_ROUTE = '/api/dsh-qols/studio/skills'
    const STUDIO_COMMANDS_ROUTE = '/api/dsh-qols/studio/commands'
    const STUDIO_RULES_ROUTE = '/api/dsh-qols/studio/rules'
    const STUDIO_AGENTS_ROUTE = '/api/dsh-qols/studio/agents'
    const STUDIO_EXPERT_ROUTE = '/api/dsh-qols/studio/expert'
    const STUDIO_INSTRUCTION_ROUTE = '/api/dsh-qols/studio/instruction'
    const RELEASES_NOTES_ROUTE = '/api/dsh-qols/releases/notes'
    const RELEASES_SOURCE_URL = 'https://github.com/deepseek-ai/deepseek-harness/releases'
    const NS = 'dsh-qols'

    const DICTS = {
      en: {
        nav: 'QoLs bundle',
        pageTitle: 'QoLs',
        pageHint: 'Usage and Prompt Studio for skills, commands, rules, agent presets and the global AGENTS.md.',
        close: 'Close',
        diagTitle: 'Diagnostics',
        diagHint: 'Registration status of every QoLs feature. The report carries no tokens, prompts or message text.',
        diagCheck: 'Check again',
        diagCopy: 'Copy report',
        diagCopied: 'Report copied',
        diagFailed: 'Diagnostics are unavailable',
        diagOk: 'working',
        diagDegraded: 'degraded',
        diagFailedState: 'failed',
        diagUnregistered: 'not registered',
        usageTitle: 'Usage',
        usageHint: 'One usage card: today cost and tokens, wallet balances, a full-day peak timeline in the sidebar footer, plus the current session cost and a per-turn cost line under every finished answer. Prices are USD per 1M tokens and live in storages/qols/usage/settings.json.',
        usageToday: 'Today',
        usageBalance: 'Balance',
        usagePeak: 'Peak',
        usageOffPeak: 'Off-peak',
        usageWeekend: 'Weekend',
        usageHoliday: 'Holiday',
        usageAllDay: 'all day',
        usageIn: 'in',
        usageTokens: 'tokens',
        usageTurn: 'Turn cost',
        usageCalls: 'calls',
        usageHideCostMeter: 'Hide the cost-meter card while this card is shown',
        usageShowTokens: 'Show the token count on the card',
        usageShowAmounts: "Show today's cost and wallet balance on the card",
        usageUnavailable: 'Usage data is unavailable',
        usageEmpty: 'No model calls yet',
        usageHidden: 'Amounts are hidden',
        usageGrant: 'grant',
        usageLow: 'Low balance',
        usageSettingsSaved: 'Saved',
        usageSettingsFailed: 'Could not save',
        releaseNotesTitle: 'DSH release notes',
        releaseNotesSelect: 'Release',
        releaseNotesHint: 'Official DeepSeek Harness releases from GitHub, compared with the installed DSH version. Notes are cached locally and refreshed every six hours.',
        releaseNotesInstalled: 'Installed',
        releaseNotesInstalledUnknown: 'Installed version unknown',
        releaseNotesLatest: 'Latest',
        releaseNotesUpdated: 'Updated',
        releaseNotesRefresh: 'Check again',
        releaseNotesRefreshing: 'Checking…',
        releaseNotesGithub: 'GitHub releases',
        releaseNotesOpenGithub: 'Open on GitHub',
        releaseNotesCurrent: 'Current',
        releaseNotesNewer: 'Newer',
        releaseNotesPrerelease: 'Pre-release',
        releaseNotesLoading: 'Loading release notes…',
        releaseNotesEmpty: 'No releases yet',
        releaseNotesEmptyBody: 'This release has no notes attached.',
        releaseNotesFailed: 'Release notes are unavailable',
        releaseNotesRefreshFailed: 'Could not refresh',
        releaseNotesLanguage: 'Notes language',
        studioTitle: 'Prompt Studio',
            studioChat: 'Create via chat',
        studioChatFailed: 'Chat hand-off is unavailable in this DSH build',
        studioChatPromptSkills: 'I want to create a DSH skill. Please interview me first. My answers:\n1. What should the skill do?\n2. When should the model use it?\n3. Which steps, checks or rules must it follow?\n4. Where should it live — project .dsh/skills or DSH home?\n\nAsk follow-up questions if anything is unclear. Do not write files until I confirm the plan.',
        studioChatPromptRules: 'I want to create a DSH rule. Please interview me first. My answers:\n1. What behaviour should the rule enforce?\n2. When does it apply, and when not?\n3. Is it project-scoped or global?\n4. Should it be strict or a recommendation?\n\nAsk follow-up questions if anything is unclear. Do not write files until I confirm the plan.',
        studioChatPromptCommands: 'I want to create a DSH slash command. Please interview me first. My answers:\n1. What should the command do?\n2. What arguments does it take?\n3. Is it a prompt command or a shell command?\n4. Should it run in the current session or start a new one?\n\nAsk follow-up questions if anything is unclear. Do not write files until I confirm the plan.',
        studioChatPromptAgents: 'I want to create a DSH agent expert. Please interview me first. My answers:\n1. What is the agent for, and what role should it play?\n2. Which capabilities does it need (files, file search, shell, web, task list, asking the user, time context, project instructions, context compaction)?\n3. Any extra plugin packages beyond those?\n\nAsk follow-up questions if anything is unclear. After I confirm the plan, create it with POST /api/dsh-qols/studio/agents (JSON: id, name, description, order, persona, caps, extra) — it registers live; do not edit profile files.',
        studioHint: 'Skills are plain files DSH loads from the project and from the DSH home. Edits here appear in the next session.',
        studioTabSkills: 'Skills',
        studioTabCommands: 'Commands',
        studioTabRules: 'Rules',
        studioTabAgents: 'Agents',
        studioTabInstruction: 'Global AGENTS.md',
        studioLead: 'Author skills, commands, rules, agent presets and your global instructions without leaving this session.',
        studioTabSkillsHint: 'Reusable workflows',
        studioTabCommandsHint: 'Slash commands',
        studioTabRulesHint: 'Always-on guidance',
        studioTabAgentsHint: 'Custom experts',
        studioTabInstructionHint: 'Global instructions',
        studioTabSkillsDesc: 'Skills are folders with a SKILL.md that DSH can load in later sessions.',
        studioTabCommandsDesc: 'Slash commands expand into a prompt or say a fixed message.',
        studioTabRulesDesc: 'Rules are always-on guidance injected into the prompt while they are enabled.',
        studioTabAgentsDesc: 'Create focused experts — architect, DevOps, QA — and pick them in the chat agent selector for new sessions.',
        studioTabInstructionDesc: 'The global AGENTS.md in DSH home, read by new sessions before project instructions.',
        studioLoading: 'Loading Prompt Studio…',
        instructionHint: 'The global AGENTS.md in the DSH home. New sessions read it before the project files; the open session keeps the copy it started with.',
        instructionMissing: 'No AGENTS.md yet — saving creates it.',
        instructionSave: 'Save',
        instructionReload: 'Reload',
        instructionSaved: 'Saved',
        instructionDirty: 'Unsaved changes',
        instructionFailed: 'Could not read the file',
        instructionLimit: 'bytes',
        studioSaveFailed: 'Could not save',
        studioSoon: 'Coming in a later step: the panel is reserved, the editor is not built yet.',
        studioNew: 'New skill',
        studioEdit: 'Edit',
        studioDelete: 'Delete',
        studioSave: 'Save',
        studioCancel: 'Cancel',
        studioName: 'Name (kebab-case)',
        studioDescription: 'Description',
        studioWhenToUse: 'When to use (optional)',
        studioBody: 'Instructions (markdown)',
        studioSource: 'Where to save',
        studioProject: 'Project (.dsh/skills)',
        studioUser: 'User (DSH home)',
        studioEmpty: 'No skills yet. Create the first one — it is a folder with a SKILL.md.',
        studioSaved: 'Skill saved',
        studioDeleted: 'Skill deleted',
        studioFailed: 'Prompt Studio request failed',
        studioProjectUnavailable: 'The project root is unavailable: DSH did not start inside a git repository.',
        studioCount: 'skills',
        studioCountOne: 'skill',
        studioSearch: 'Search',
        likedNav: 'Liked plugins',
        likedTitle: 'Liked plugins',
        likedHint: 'Plugins that work well with QoLs and do not conflict with it. Install or remove them here, without leaving Settings. They are third-party plugins by other developers — not built by this plugin\'s author; all credit goes to their authors.',
        likedInstalled: 'Installed',
        likedChecking: 'Checking…',
        likedNotInstalled: 'Not installed',
        likedInstall: 'Install',
        likedRemove: 'Remove',
        likedUpdate: 'Update',
        likedUpdateTo: 'Update available',
        likedActivate: 'Turn on',
        likedDeactivate: 'Turn off',
        likedApplied: 'Applied.',
        likedCheckUpdates: 'Check for updates',
        likedCheckingUpdates: 'Checking…',
        likedUpToDate: 'All plugins are up to date.',
        likedUpdateFound: '1 update available.',
        likedUpdatesFound: 'updates available.',
        likedCheckFailed: 'Could not check for updates.',
        likedWorking: 'Working…',
        likedRestart: 'Restart DSH to load the change.',
        likedFailed: 'Could not update the plugin',
        likedBillionContext: 'Context compression for long sessions — keeps the working context small and stable.',
        likedBetterSidebar: 'A working sidebar with files, editor, Git, terminal and subagents.',
        likedDshMarket: 'The plugin market that installs, updates and toggles the other plugins in this list.',
        likedWindowsMcp: 'Windows desktop automation through the MCP bridge: screenshots, UI automation, input, clipboard, processes and registry.',
        likedManageSession: 'Session console for active and archived chats: archive view, workspace search, restore, recycle-bin delete and health checks.',
        likedRepair: 'Fix language',
        likedRepairRestart: 'The Manage Session language fix is applied. Restart DSH to load it.',
        likedRepairAlready: 'The Manage Session language fix is already applied.',
        likedRepairFailed: 'Could not apply the Manage Session fix',
        likedRepo: 'Open repository',
        studioNoMatches: 'Nothing matches this search',
        studioConfirmDelete: 'Delete this skill? The file is removed from disk.',
        studioConfirmShort: 'Delete?',
        studioCmdNew: 'New command',
        studioCmdCount: 'commands',
        studioCmdCountOne: 'command',
        studioCmdType: 'What the command does',
        studioCmdPrompt: 'Send a prompt to the agent',
        studioCmdSay: 'Return a fixed line',
        studioCmdText: 'Text sent to the agent ({input} is replaced with what you type after the command)',
        studioCmdEmpty: 'No commands yet. A command runs from the composer as /name and costs no model tokens.',
        studioCmdHint: 'Registered commands appear in the composer slash list right away.',
        studioCmdArgs: 'Placeholders: {input} for the whole tail, {args} for all arguments, {args[0]} for one argument.',
        studioReadOnly: 'read-only',
        studioModelInvocation: 'The model may invoke this skill',
        studioUserInvocable: 'Available as /name',
        studioRuleNew: 'New rule',
        studioRuleCount: 'rules',
        studioRuleCountOne: 'rule',
        studioRuleHint: 'Always-apply instructions. Each enabled rule is its own prompt section, so edits, toggles and deletions apply to the next model step without a restart. Rule size is not capped; /rule <name> applies one rule to the current session right away.',
        studioRuleEnabled: 'Enabled',
        studioRulePreview: 'What the model receives',
        studioRuleEmpty: 'No rules yet. A rule is a markdown file whose text is added to the system prompt.',
        studioRuleSaved: 'Rule saved',
        studioRuleDeleted: 'Rule deleted',
        studioRuleConfirmDelete: 'Delete this rule? The file is removed from disk.',
        studioAgentNew: 'New expert',
        studioAgentCount: 'experts',
        studioAgentCountOne: 'expert',
        studioAgentHint: 'Build your own expert agents focused on a role or task. Each expert is its own DSH agent preset with its own instructions and capabilities; choose one when starting a new chat.',
        studioAgentUnavailable: 'The agent preset service is not available in this build, so agents cannot be listed or created.',
        studioAgentEmpty: 'No DSH presets were reported. Start DSH once with the agent preset registry loaded and they appear here.',
        studioAgentDefaultBadge: 'default',
        studioAgentBroken: 'broken',
        studioAgentManagedBadge: 'expert',
        studioAgentShow: 'Composition',
        studioAgentHide: 'Hide',
        studioAgentId: 'Agent id (kebab-case)',
        studioAgentOrder: 'Order (optional)',
        studioAgentPersona: 'Expert instructions',
        studioAgentPersonaHint: 'The role and rules this agent follows. Registered variables such as {{model}} are interpolated; unknown {{…}} placeholders break the prompt.',
        studioAgentCaps: 'Capabilities',
        studioAgentCap_fs: 'Files (read, write, edit)',
        studioAgentCap_search: 'File search',
        studioAgentCap_shell: 'Shell commands',
        studioAgentCap_web: 'Web search and fetch',
        studioAgentCap_todo: 'Task list',
        studioAgentCap_ask: 'Ask the user',
        studioAgentCap_time: 'Time context',
        studioAgentCap_instructions: 'Project instructions (AGENTS.md)',
        studioAgentCap_compaction: 'Context compaction',
        studioAgentExtra: 'Extra plugins (advanced), one package name per line',
        studioAgentSave: 'Create expert',
        studioAgentSaveEdit: 'Save changes',
        studioAgentSaved: 'Expert created and registered. Pick it in the agent selector of a new chat.',
        studioAgentUpdated: 'Expert updated and re-registered.',
        studioAgentDeleted: 'Expert deleted',
        studioAgentFailedLoad: 'Expert saved, but DSH could not load it',
        studioAgentLiveHint: 'Experts are stored in storages/qols/studio/agents.json and registered live. DSH locks an agent preset after the first message, and an already-open picker may need a new chat or page reload to show new experts.',
        studioAgentCopy: 'Copy',
        studioAgentCopied: 'Copied',
        studioAgentCopyComposition: 'Copy YAML',
        studioAgentPickerTitle: 'How to choose an expert in chat',
        studioAgentPickerHint: 'Open a new chat and click the agent chip in the composer or on the start screen. Each expert appears in that selector with its name and description; DSH locks the choice after the first message.',
        studioAgentMyTitle: 'My experts',
        studioAgentMyHint: 'Your custom presets. They stay here even if DSH reports a loading problem, so you can fix them.',
        studioAgentNoExperts: 'No custom experts yet. Start from a template or create one from scratch.',
        studioAgentTemplatesTitle: 'Start from a template',
        studioAgentTemplatesHint: 'Pick a focused role, then adjust its instructions and capabilities before saving.',
        studioAgentPresetsTitle: 'DSH presets',
        studioAgentPresetsHint: 'Presets shipped by DSH and other plugins. They are read-only here.',
        studioAgentStatusReady: 'ready',
        studioAgentStatusFailed: 'failed to load',
        studioAgentStatusUnregistered: 'not registered',
        studioAgentCapsShort: 'capabilities',
        studioAgentTemplateUse: 'Use template',
        studioAgentLoadError: 'Load error',
        studioAgentTemplate_architect: 'Architect',
        studioAgentTemplateDesc_architect: 'Designs structure, interfaces and trade-offs before code is written.',
        studioAgentTemplate_devops: 'DevOps',
        studioAgentTemplateDesc_devops: 'Sets up builds, deployment, environments and service operations.',
        studioAgentTemplate_qa: 'QA',
        studioAgentTemplateDesc_qa: 'Designs test scenarios, hunts regressions and writes reproducible checks.',
        studioAgentTemplate_codeReviewer: 'Code reviewer',
        studioAgentTemplateDesc_codeReviewer: 'Reviews changes for correctness, risks and readability.',
        studioAgentTemplate_security: 'Security',
        studioAgentTemplateDesc_security: 'Looks for vulnerabilities, unsafe assumptions and access risks.',
        studioAgentTemplate_techWriter: 'Tech writer',
        studioAgentTemplateDesc_techWriter: 'Writes clear documentation and guides for users and developers.',
        agentPickerLabel: 'Agent',
        agentPickerNone: 'No agent',
        agentPickerNoneHint: 'Default DSH mode, no custom expert',
        agentPickerMyExperts: 'My experts',
        agentPickerDshPresets: 'DSH presets',
        agentPickerLoading: 'Loading agents…',
        agentPickerEmpty: 'No agents available',
        agentPickerLoadFailed: 'Could not load agents',
        agentPickerSelectFailed: 'Could not change the agent',
        agentPickerLockedNote: 'Personal experts apply in this chat on every turn. Built-in DSH presets open a new chat once this chat has started.',
        agentPickerFreshNote: 'Built-in DSH preset selection for this chat before its first message.',
        agentPickerExpertNote: 'Applies in this chat on every turn without opening a new chat.',
        agentPickerNoneClearHint: 'Remove the personal expert from this chat',
        agentPickerFailedBadge: 'failed to load',
        agentPickerDefaultBadge: 'default',
        agentPickerPresetStandard: 'Standard mode',
        agentPickerPresetPtc: 'PTC mode',
        agentPickerPresetChat: 'Chat mode',
        agentPickerPresetMinimal: 'Minimal mode',
        agentPickerPresetCordis: 'Creator mode',
        studioCmdRegistered: 'registered',
        studioCmdUnregistered: 'not registered',
      },
      ru: {
        nav: 'Сборка QoLs',
        pageTitle: 'QoLs',
        pageHint: 'Расходы и Prompt Studio для навыков, команд, правил, пресетов агентов и глобального AGENTS.md.',
        close: 'Закрыть',
        diagTitle: 'Диагностика',
        diagHint: 'Статус регистрации всех фич QoLs. В отчёте нет токенов, промптов и текста сообщений.',
        diagCheck: 'Проверить снова',
        diagCopy: 'Скопировать отчёт',
        diagCopied: 'Отчёт скопирован',
        diagFailed: 'Диагностика недоступна',
        diagOk: 'работает',
        diagDegraded: 'деградация',
        diagFailedState: 'ошибка',
        diagUnregistered: 'не зарегистрирована',
        usageTitle: 'Расходы',
        usageHint: 'Единая карточка расходов: стоимость и токены за сегодня, баланс кошельков и полоса пика на весь день в футере боковой панели, а также стоимость текущей сессии и строка стоимости под каждым завершённым ответом. Цены — доллары за 1M токенов, лежат в storages/qols/usage/settings.json.',
        usageToday: 'Сегодня',
        usageBalance: 'Баланс',
        usagePeak: 'Пик',
        usageOffPeak: 'Вне пика',
        usageWeekend: 'Выходной',
        usageHoliday: 'Праздник',
        usageAllDay: 'весь день',
        usageIn: 'через',
        usageTokens: 'токенов',
        usageTurn: 'Стоимость хода',
        usageCalls: 'вызовов',
        usageHideCostMeter: 'Скрывать карточку cost-meter, пока эта включена',
        usageShowTokens: 'Показывать количество токенов',
        usageShowAmounts: 'Показывать расход за сегодня и баланс кошелька',
        usageUnavailable: 'Данные о расходах недоступны',
        usageEmpty: 'Пока не было вызовов модели',
        usageHidden: 'Суммы скрыты',
        usageGrant: 'грант',
        usageLow: 'Низкий баланс',
        usageSettingsSaved: 'Сохранено',
        usageSettingsFailed: 'Не удалось сохранить',
        releaseNotesTitle: 'Релизы DSH',
        releaseNotesSelect: 'Релиз',
        releaseNotesHint: 'Официальные релизы DeepSeek Harness с GitHub в сравнении с установленной версией DSH. Заметки кешируются локально и обновляются каждые шесть часов.',
        releaseNotesInstalled: 'Установлено',
        releaseNotesInstalledUnknown: 'Установленная версия неизвестна',
        releaseNotesLatest: 'Последний',
        releaseNotesUpdated: 'Обновлено',
        releaseNotesRefresh: 'Проверить снова',
        releaseNotesRefreshing: 'Проверяем…',
        releaseNotesGithub: 'Релизы на GitHub',
        releaseNotesOpenGithub: 'Открыть на GitHub',
        releaseNotesCurrent: 'Текущий',
        releaseNotesNewer: 'Новее',
        releaseNotesPrerelease: 'Пре-релиз',
        releaseNotesLoading: 'Загружаем релизы…',
        releaseNotesEmpty: 'Релизов пока нет',
        releaseNotesEmptyBody: 'У этого релиза нет заметок.',
        releaseNotesFailed: 'Релизы недоступны',
        releaseNotesRefreshFailed: 'Не удалось обновить',
        releaseNotesLanguage: 'Язык заметок',
        studioTitle: 'Prompt Studio',
            studioChat: 'Создать через чат',
        studioChatFailed: 'Передача в чат недоступна в этой сборке DSH',
        studioChatPromptSkills: 'Хочу создать навык DSH. Сначала расспроси меня. Мои ответы:\n1. Что должен делать навык?\n2. Когда модель должна его применять?\n3. Какие шаги, проверки или правила он обязан соблюдать?\n4. Где он должен лежать — в проекте .dsh/skills или в DSH home?\n\nЗадай уточняющие вопросы, если что-то непонятно. Не пиши файлы, пока я не подтвержу план.',
        studioChatPromptRules: 'Хочу создать правило DSH. Сначала расспроси меня. Мои ответы:\n1. Какое поведение должно закреплять правило?\n2. Когда оно применяется, а когда нет?\n3. Оно для проекта или глобальное?\n4. Это строгое требование или рекомендация?\n\nЗадай уточняющие вопросы, если что-то непонятно. Не пиши файлы, пока я не подтвержу план.',
        studioChatPromptCommands: 'Хочу создать слэш-команду DSH. Сначала расспроси меня. Мои ответы:\n1. Что должна делать команда?\n2. Какие аргументы она принимает?\n3. Это prompt-команда или shell-команда?\n4. Она работает в текущей сессии или открывает новую?\n\nЗадай уточняющие вопросы, если что-то непонятно. Не пиши файлы, пока я не подтвержу план.',
        studioChatPromptAgents: 'Хочу создать агента-эксперта DSH. Сначала расспроси меня. Мои ответы:\n1. Для чего агент и какую роль он должен играть?\n2. Какие возможности ему нужны (файлы, поиск по файлам, оболочка, веб, список задач, вопросы пользователю, контекст времени, инструкции проекта, сжатие контекста)?\n3. Нужны ли дополнительные пакеты плагинов сверх этих?\n\nЗадай уточняющие вопросы, если что-то непонятно. После подтверждения плана создай его через POST /api/dsh-qols/studio/agents (JSON: id, name, description, order, persona, caps, extra) — он регистрируется сразу; файлы профиля не правь.',
        studioHint: 'Навыки — это обычные файлы, которые DSH читает из проекта и из DSH home. Правки здесь появятся в следующей сессии.',
        studioTabSkills: 'Навыки',
        studioTabCommands: 'Команды',
        studioTabRules: 'Правила',
        studioTabAgents: 'Агенты',
        studioTabInstruction: 'Глобальный AGENTS.md',
        studioLead: 'Навыки, команды, правила, пресеты агентов и глобальные инструкции — в одном месте, без выхода из сессии.',
        studioTabSkillsHint: 'Переиспользуемые сценарии',
        studioTabCommandsHint: 'Слэш-команды',
        studioTabRulesHint: 'Постоянные правила',
        studioTabAgentsHint: 'Свои эксперты',
        studioTabInstructionHint: 'Глобальные инструкции',
        studioTabSkillsDesc: 'Навык — это папка с SKILL.md, которую DSH сможет подключать в следующих сессиях.',
        studioTabCommandsDesc: 'Слэш-команды раскрываются в промпт или произносят заданный текст.',
        studioTabRulesDesc: 'Правила добавляются в промпт постоянно, пока включены.',
        studioTabAgentsDesc: 'Создавай экспертов под задачу — архитектор, DevOps, QA — и выбирай их в селекторе агента при новом чате.',
        studioTabInstructionDesc: 'Глобальный AGENTS.md в DSH home: новые сессии читают его раньше инструкций проекта.',
        studioLoading: 'Загрузка Prompt Studio…',
        instructionHint: 'Глобальный AGENTS.md в DSH home. Новые сессии читают его раньше файлов проекта; открытая сессия сохраняет копию, с которой началась.',
        instructionMissing: 'AGENTS.md ещё нет — сохранение создаст его.',
        instructionSave: 'Сохранить',
        instructionReload: 'Перечитать',
        instructionSaved: 'Сохранено',
        instructionDirty: 'Есть несохранённые изменения',
        instructionFailed: 'Не удалось прочитать файл',
        instructionLimit: 'байт',
        studioSaveFailed: 'Не удалось сохранить',
        studioSoon: 'Появится на следующем шаге: вкладка зарезервирована, редактор ещё не собран.',
        studioNew: 'Новый навык',
        studioEdit: 'Изменить',
        studioDelete: 'Удалить',
        studioSave: 'Сохранить',
        studioCancel: 'Отмена',
        studioName: 'Имя (kebab-case)',
        studioDescription: 'Описание',
        studioWhenToUse: 'Когда применять (необязательно)',
        studioBody: 'Инструкции (markdown)',
        studioSource: 'Куда сохранить',
        studioProject: 'Проект (.dsh/skills)',
        studioUser: 'Пользователь (DSH home)',
        studioEmpty: 'Навыков пока нет. Создай первый — это папка с SKILL.md.',
        studioSaved: 'Навык сохранён',
        studioDeleted: 'Навык удалён',
        studioFailed: 'Запрос Prompt Studio не удался',
        studioProjectUnavailable: 'Корень проекта недоступен: DSH запущен не внутри git-репозитория.',
        studioCount: 'навыков',
        studioCountOne: 'навык',
        studioSearch: 'Поиск',
        likedNav: 'Любимые плагины',
        likedTitle: 'Любимые плагины',
        likedHint: 'Плагины, которые хорошо дополняют QoLs и не конфликтуют с ним. Устанавливайте и удаляйте их здесь, не выходя из настроек. Это сторонние плагины других разработчиков — не работа автора QoLs; вся благодарность их авторам.',
        likedInstalled: 'Установлен',
        likedChecking: 'Проверяю…',
        likedNotInstalled: 'Не установлен',
        likedInstall: 'Установить',
        likedRemove: 'Удалить',
        likedUpdate: 'Обновить',
        likedUpdateTo: 'Доступно обновление',
        likedActivate: 'Включить',
        likedDeactivate: 'Выключить',
        likedApplied: 'Применено.',
        likedCheckUpdates: 'Проверить обновления',
        likedCheckingUpdates: 'Проверяю…',
        likedUpToDate: 'Все плагины обновлены.',
        likedUpdateFound: 'Доступно обновление.',
        likedUpdatesFound: 'обновлений доступно.',
        likedCheckFailed: 'Не удалось проверить обновления.',
        likedWorking: 'Работаю…',
        likedRestart: 'Перезапустите DSH, чтобы загрузить изменение.',
        likedFailed: 'Не удалось обновить плагин',
        likedBillionContext: 'Сжатие контекста для длинных сессий — рабочий контекст остаётся небольшим и стабильным.',
        likedBetterSidebar: 'Рабочий сайдбар с файлами, редактором, Git, терминалом и субагентами.',
        likedDshMarket: 'Магазин плагинов, который устанавливает, обновляет и переключает остальные плагины из этого списка.',
        likedWindowsMcp: 'Автоматизация рабочего стола Windows через MCP-мост: скриншоты, UI-автоматизация, ввод, буфер обмена, процессы и реестр.',
        likedManageSession: 'Консоль сессий: активные и архивные чаты, поиск по рабочей области, восстановление, удаление в корзину и проверки состояния.',
        likedRepair: 'Починить язык',
        likedRepairRestart: 'Исправление языка Manage Session применено. Перезапустите DSH, чтобы загрузить его.',
        likedRepairAlready: 'Исправление языка Manage Session уже применено.',
        likedRepairFailed: 'Не удалось применить исправление Manage Session',
        likedRepo: 'Открыть репозиторий',
        studioNoMatches: 'Ничего не найдено',
        studioConfirmDelete: 'Удалить навык? Файл будет удалён с диска.',
        studioConfirmShort: 'Удалить?',
        studioCmdNew: 'Новая команда',
        studioCmdCount: 'команд',
        studioCmdCountOne: 'команда',
        studioCmdType: 'Что делает команда',
        studioCmdPrompt: 'Отправить промпт агенту',
        studioCmdSay: 'Вернуть фиксированную строку',
        studioCmdText: 'Текст для агента ({input} заменяется тем, что наберёшь после команды)',
        studioCmdEmpty: 'Команд пока нет. Команда запускается из композера как /имя и не тратит токены модели.',
        studioCmdHint: 'Зарегистрированные команды сразу появляются в списке слэш-команд композера.',
        studioCmdArgs: 'Подстановки: {input} — весь хвост строки, {args} — все аргументы, {args[0]} — один аргумент.',
        studioReadOnly: 'только чтение',
        studioModelInvocation: 'Модель может вызывать этот навык',
        studioUserInvocable: 'Доступен как /имя',
        studioRuleNew: 'Новое правило',
        studioRuleCount: 'правил',
        studioRuleCountOne: 'правило',
        studioRuleHint: 'Always-apply инструкции. Каждое включённое правило — отдельная секция промпта, поэтому правки, переключение и удаление применяются к следующему шагу модели без перезапуска. Размер правил не ограничен; /rule <имя> применяет правило к текущей сессии сразу.',
        studioRuleEnabled: 'Включено',
        studioRulePreview: 'Что получает модель',
        studioRuleEmpty: 'Правил пока нет. Правило — markdown-файл, текст которого добавляется в системный промпт.',
        studioRuleSaved: 'Правило сохранено',
        studioRuleDeleted: 'Правило удалено',
        studioRuleConfirmDelete: 'Удалить правило? Файл будет удалён с диска.',
        studioAgentNew: 'Новый эксперт',
        studioAgentCount: 'экспертов',
        studioAgentCountOne: 'эксперт',
        studioAgentHint: 'Собери своего агента-эксперта под роль или задачу. Каждый эксперт — отдельный пресет DSH со своими инструкциями и возможностями; выбери его при создании нового чата.',
        studioAgentUnavailable: 'Сервис пресетов агентов в этой сборке недоступен, поэтому список пуст и создание невозможно.',
        studioAgentEmpty: 'Пресеты DSH не найдены. Запусти DSH один раз с загруженным реестром пресетов — они появятся здесь.',
        studioAgentDefaultBadge: 'по умолчанию',
        studioAgentBroken: 'сломан',
        studioAgentManagedBadge: 'эксперт',
        studioAgentShow: 'Состав',
        studioAgentHide: 'Скрыть',
        studioAgentId: 'Id агента (kebab-case)',
        studioAgentOrder: 'Порядок (необязательно)',
        studioAgentPersona: 'Инструкции эксперта',
        studioAgentPersonaHint: 'Роль и правила, которым следует агент. Зарегистрированные переменные вроде {{model}} подставляются; неизвестные заполнители {{…}} ломают промпт.',
        studioAgentCaps: 'Возможности',
        studioAgentCap_fs: 'Файлы (чтение, запись, правка)',
        studioAgentCap_search: 'Поиск по файлам',
        studioAgentCap_shell: 'Команды оболочки',
        studioAgentCap_web: 'Веб-поиск и загрузка страниц',
        studioAgentCap_todo: 'Список задач',
        studioAgentCap_ask: 'Вопросы пользователю',
        studioAgentCap_time: 'Контекст времени',
        studioAgentCap_instructions: 'Инструкции проекта (AGENTS.md)',
        studioAgentCap_compaction: 'Сжатие контекста',
        studioAgentExtra: 'Дополнительные плагины (для опытных), по одному имени пакета в строке',
        studioAgentSave: 'Создать эксперта',
        studioAgentSaveEdit: 'Сохранить изменения',
        studioAgentSaved: 'Эксперт создан и зарегистрирован. Выбери его в селекторе агента нового чата.',
        studioAgentUpdated: 'Эксперт обновлён и перерегистрирован.',
        studioAgentDeleted: 'Эксперт удалён',
        studioAgentFailedLoad: 'Эксперт сохранён, но DSH не смог его загрузить',
        studioAgentLiveHint: 'Эксперты хранятся в storages/qols/studio/agents.json и регистрируются сразу. DSH фиксирует пресет агента после первого сообщения; уже открытому селектору может понадобиться новый чат или перезагрузка страницы, чтобы увидеть новых экспертов.',
        studioAgentCopy: 'Копировать',
        studioAgentCopied: 'Скопировано',
        studioAgentCopyComposition: 'Копировать YAML',
        studioAgentPickerTitle: 'Как выбрать эксперта в чате',
        studioAgentPickerHint: 'Открой новый чат и нажми чип агента в композере или на стартовом экране. Каждый эксперт появится в селекторе со своим именем и описанием; после первого сообщения DSH фиксирует выбор.',
        studioAgentMyTitle: 'Мои эксперты',
        studioAgentMyHint: 'Твои пресеты. Они остаются здесь, даже если DSH сообщил об ошибке загрузки, чтобы их можно было исправить.',
        studioAgentNoExperts: 'Своих экспертов пока нет. Начни с шаблона или создай с нуля.',
        studioAgentTemplatesTitle: 'Начать с шаблона',
        studioAgentTemplatesHint: 'Выбери роль, затем поправь инструкции и возможности перед сохранением.',
        studioAgentPresetsTitle: 'Пресеты DSH',
        studioAgentPresetsHint: 'Пресеты DSH и других плагинов. Здесь они только для просмотра.',
        studioAgentStatusReady: 'готов',
        studioAgentStatusFailed: 'ошибка загрузки',
        studioAgentStatusUnregistered: 'не зарегистрирован',
        studioAgentCapsShort: 'возможностей',
        studioAgentTemplateUse: 'Взять шаблон',
        studioAgentLoadError: 'Ошибка загрузки',
        studioAgentTemplate_architect: 'Архитектор',
        studioAgentTemplateDesc_architect: 'Проектирует структуру, интерфейсы и компромиссы до написания кода.',
        studioAgentTemplate_devops: 'DevOps',
        studioAgentTemplateDesc_devops: 'Настраивает сборку, деплой, окружения и эксплуатацию сервисов.',
        studioAgentTemplate_qa: 'QA',
        studioAgentTemplateDesc_qa: 'Проверяет сценарии, ищет регрессии и пишет воспроизводимые проверки.',
        studioAgentTemplate_codeReviewer: 'Ревьюер кода',
        studioAgentTemplateDesc_codeReviewer: 'Просматривает изменения на корректность, риски и читаемость.',
        studioAgentTemplate_security: 'Безопасность',
        studioAgentTemplateDesc_security: 'Ищет уязвимости, небезопасные допущения и риски доступа.',
        studioAgentTemplate_techWriter: 'Техписатель',
        studioAgentTemplateDesc_techWriter: 'Пишет понятную документацию и инструкции для пользователей и разработчиков.',
        agentPickerLabel: 'Агент',
        agentPickerNone: 'Без агента',
        agentPickerNoneHint: 'Обычный режим DSH без выбранного эксперта',
        agentPickerMyExperts: 'Мои эксперты',
        agentPickerDshPresets: 'Пресеты DSH',
        agentPickerLoading: 'Загрузка агентов…',
        agentPickerEmpty: 'Нет доступных агентов',
        agentPickerLoadFailed: 'Не удалось загрузить агентов',
        agentPickerSelectFailed: 'Не удалось сменить агента',
        agentPickerLockedNote: 'Личные эксперты действуют в этом чате на каждом ходе. Встроенные пресеты DSH откроют новый чат, если этот чат уже начат.',
        agentPickerFreshNote: 'Выбор встроенного пресета DSH для этого чата до первого сообщения.',
        agentPickerExpertNote: 'Действует в этом чате на каждом ходе, новый чат не открывается.',
        agentPickerNoneClearHint: 'Убрать личного эксперта из этого чата',
        agentPickerFailedBadge: 'ошибка загрузки',
        agentPickerDefaultBadge: 'по умолчанию',
        agentPickerPresetStandard: 'Стандартный режим',
        agentPickerPresetPtc: 'Режим PTC',
        agentPickerPresetChat: 'Режим чата',
        agentPickerPresetMinimal: 'Минимальный режим',
        agentPickerPresetCordis: 'Режим создателя',
        studioCmdRegistered: 'зарегистрирована',
        studioCmdUnregistered: 'не зарегистрирована',
      },
    }

    const CSS = [
      ".qols-settings,.qols-dialog-overlay,.qols-usage,.qols-turn{box-sizing:border-box}",
      ".qols-settings *,.qols-dialog-overlay *,.qols-usage *,.qols-turn *{box-sizing:border-box}",
      ".qols-settings button,.qols-dialog-overlay button{font:inherit}",
      ".qols-settings button:focus-visible,.qols-dialog-overlay button:focus-visible,.qols-settings input:focus-visible,.qols-settings textarea:focus-visible,.qols-settings select:focus-visible,.qols-usage button:focus-visible,.qols-turn summary:focus-visible,.qols-settings a:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}",
      ".qols-settings{display:flex;flex-direction:column;gap:20px;padding:0 2px 8px;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family)}",
      ".qols-page-head{display:flex;flex-direction:column;gap:6px;padding:0 2px}",
      ".qols-page-title{margin:0;font:var(--dsw-font-l-20);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".qols-page-desc{margin:0;max-width:560px;font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary)}",
      ".qols-group{display:flex;flex-direction:column;gap:10px}",
      ".qols-group-title{margin:0;padding:0 2px;font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}",
      ".qols-stack{display:flex;flex-direction:column;gap:12px}",
      ".qols-feature{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:start;gap:14px;padding:16px;border-radius:var(--dsw-radius-xl);border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill)}",
      ".qols-feature-icon{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;flex:none;border-radius:var(--dsw-radius-md);border:0.5px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-secondary)}",
      ".qols-feature-icon svg{width:18px;height:18px;display:block}",
      ".qols-feature-main{display:flex;flex-direction:column;gap:4px;min-width:0;padding-top:1px}",
      ".qols-feature-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:22px}",
      ".qols-feature-title{margin:0;font:var(--dsw-font-s-strong-14);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".qols-feature-head>.qols-feature-title{flex:0 1 auto}",
      ".qols-feature-desc{margin:0;font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary)}",
      ".qols-feature-edit{flex:none;height:28px;padding:0 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);cursor:pointer}",
      "@media (hover: hover){.qols-feature-edit:hover{background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-card{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:var(--dsw-radius-xl);border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill)}",
      ".qols-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:28px}",
      ".qols-card-head>.qols-feature-title{flex:1 1 auto}",
      ".qols-diag{display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:var(--dsw-radius-xl);border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill)}",
      ".qols-diag-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:28px}",
      ".qols-diag-head>.qols-feature-title{flex:1 1 auto}",
      ".qols-diag-button{flex:none;height:28px;padding:0 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);cursor:pointer}",
      "@media (hover: hover){.qols-diag-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-diag-button:disabled{opacity:.4;cursor:default}",
      ".qols-diag-list{display:flex;flex-direction:column}",
      ".qols-diag-row{display:grid;grid-template-columns:104px 116px minmax(0,1fr);align-items:center;gap:10px;padding:7px 0;min-width:0}",
      ".qols-diag-row+.qols-diag-row{border-top:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-diag-name{font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".qols-diag-state{display:inline-flex;align-items:center;gap:6px;justify-self:start;height:22px;padding:0 8px;border-radius:999px;font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);white-space:nowrap;color:var(--dsw-alias-label-tertiary);background:color-mix(in srgb,currentColor 12%,transparent)}",
      ".qols-diag-state::before{content:\"\";width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}",
      ".qols-diag-state[data-state=\"ok\"]{color:var(--dsw-alias-state-success-primary)}",
      ".qols-diag-state[data-state=\"degraded\"]{color:var(--dsw-alias-state-warn-primary)}",
      ".qols-diag-state[data-state=\"failed\"]{color:var(--dsw-alias-state-error-primary)}",
      ".qols-diag-state[data-state=\"unregistered\"]{color:var(--dsw-alias-label-tertiary)}",
      ".qols-diag-detail{font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
      ".qols-diag-error{font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-state-error-primary)}",
      ".qols-dialog-overlay{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--dsw-alias-bg-mask-1);pointer-events:auto}",
      ".qols-dialog{display:flex;flex-direction:column;width:min(640px,calc(100vw - 48px));max-height:min(84vh,760px);overflow:hidden;border:0;border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary)}",
      ".qols-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px;flex:none}",
      ".qols-dialog-title{flex:1;min-width:0;font:var(--dsw-font-base-strong-16);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".qols-dialog-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}",
      ".qols-dialog-close svg{width:16px;height:16px;display:block}",
      "@media (hover: hover){.qols-dialog-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}",
      ".qols-dialog-body{display:flex;flex-direction:column;gap:16px;padding:0 24px 24px;overflow:auto;min-height:0}",
      ".qols-dialog-actions{display:flex;justify-content:flex-end;gap:8px;flex:none}",
      ".qols-dialog-desc{margin:0;font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary)}",
      ".qols-dialog-section{display:flex;flex-direction:column;gap:6px}",
      ".qols-dialog-label{margin:0;font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}",
      ".qols-dialog-route{margin:0;padding:10px 12px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);font:var(--dsw-font-xxs-12);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;line-height:18px;white-space:pre-line;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}",
      ".qols-dialog-note{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary)}",
      ".qols-dialog-button{flex:none;height:28px;padding:0 10px;border:0.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);cursor:pointer}",
      "@media (hover: hover){.qols-dialog-button:hover{background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-dialog-button[data-primary=\"true\"]{background:var(--dsw-alias-button-primary-fill);box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}",
      "@media (hover: hover){.qols-dialog-button[data-primary=\"true\"]:hover{background:var(--dsw-alias-button-primary-hover)}}",
      ".qols-dialog-button[data-danger=\"true\"]{box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-state-error-secondary);color:var(--dsw-alias-state-error-primary)}",
      "@media (hover: hover){.qols-dialog-button[data-danger=\"true\"]:hover{background:var(--dsw-alias-interactive-bg-hover-danger)}}",
      ".qols-dialog-select{height:32px;max-width:100%;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);cursor:pointer}",
      ".qols-dialog-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".qols-dialog-hint{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary)}",
      ".qols-dialog-ok{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-state-success-primary)}",
      ".qols-dialog-error{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-state-error-primary)}",
      ".qols-switch-list{display:flex;flex-direction:column}",
      ".qols-switch-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:9px 0;min-height:40px}",
      ".qols-switch-row+.qols-switch-row{border-top:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-switch-label{font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);min-width:0}",
      ".qols-switch{position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer}",
      ".qols-switch[aria-checked=\"true\"]{background:var(--dsw-alias-brand-primary)}",
      ".qols-switch:disabled{opacity:.5;cursor:default}",
      ".qols-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb);transition:transform 120ms ease}",
      ".qols-switch[aria-checked=\"true\"] .qols-switch-thumb{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}",
      ".qols-usage{display:flex;flex-direction:column;gap:6px;width:100%;min-width:0;max-width:100%;padding:0 11px;color:var(--dsw-alias-label-secondary)}",
      ".qols-usage-row{display:flex;align-items:baseline;justify-content:space-between;gap:12px;height:20px}",
      ".qols-usage-pair{flex:0 1 auto;min-width:0;display:flex;align-items:baseline;gap:6px;white-space:nowrap}",
      ".qols-usage-label{font:var(--dsw-font-xxxs-11);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis}",
      ".qols-usage-value{font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}",
      ".qols-usage-skeleton{display:flex;flex-direction:column;gap:7px;padding:1px 0 3px}",
      ".qols-usage-skeleton span{display:block;height:4px;border-radius:var(--dsw-radius-xs);background:var(--dsw-alias-bg-skeleton)}",
      ".qols-usage-skeleton span:first-child{height:10px;width:100%}",
      ".qols-usage-skeleton span:nth-child(2){width:72%}",
      ".qols-usage-skeleton span:last-child{width:46%}",
      ".qols-peak{position:relative;display:flex;flex-direction:column;gap:6px;min-width:0}",
      ".qols-peak-rail{position:relative;display:flex;align-items:center;height:10px}",
      ".qols-peak-track{position:relative;display:block;width:100%;height:4px;border-radius:999px;overflow:hidden;background:color-mix(in oklab,var(--dsw-alias-state-success-primary) 52%,var(--dsw-alias-bg-layer-2))}",
      ".qols-peak-segment{position:absolute;top:0;height:100%}",
      ".qols-peak-high{background:color-mix(in oklab,var(--dsw-alias-state-error-primary) 58%,var(--dsw-alias-bg-layer-2))}",
      ".qols-peak-low{background:color-mix(in oklab,var(--dsw-alias-state-success-primary) 52%,var(--dsw-alias-bg-layer-2))}",
      ".qols-peak-marker{position:absolute;top:50%;left:25%;width:2px;height:10px;border-radius:1px;background:var(--dsw-alias-label-primary);transform:translate(-50%,-50%);transition:left 4s linear;z-index:2}",
      ".qols-peak-chip{align-self:flex-start;display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:1px 7px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font:var(--dsw-font-xxxs-11);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".qols-peak-chip::before{content:\"\";width:5px;height:5px;border-radius:50%;flex:none;background:var(--dsw-alias-state-success-primary)}",
      ".qols-peak.peak .qols-peak-chip::before{background:var(--dsw-alias-state-error-primary)}",
      ".qols-peak.weekend .qols-peak-chip::before{background:var(--dsw-alias-state-success-primary)}",
      "body.qols-hide-cost-meter .cm-footer-stack{display:none!important}",
      "body.qols-hide-cost-meter .cm-note{display:none!important}",
      ".qols-turn{margin-top:4px;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary)}",
      ".qols-turn>summary{display:flex;align-items:center;gap:6px;cursor:pointer;list-style:none;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary);width:fit-content;border-radius:var(--dsw-radius-xs)}",
      ".qols-turn>summary::-webkit-details-marker{display:none}",
      ".qols-turn>summary::before{content:\"\";width:5px;height:5px;flex:none;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-45deg);transition:transform 120ms ease}",
      ".qols-turn[open]>summary::before{transform:rotate(45deg)}",
      ".qols-turn[open]>summary{color:var(--dsw-alias-label-secondary)}",
      "@media (hover: hover){.qols-turn>summary:hover{color:var(--dsw-alias-label-primary)}}",
      ".qols-turn-body{margin-top:6px;display:flex;flex-direction:column;gap:3px;padding-left:9px;border-left:0.5px solid var(--dsw-alias-border-l2);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
      ".qols-turn-call{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-live-cost{display:inline-flex;align-items:center;gap:4px;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".qols-studio{display:flex;flex-direction:column;min-width:0;min-height:0;font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary)}",
      ".qols-studio[data-embedded=\"true\"]{flex:1 1 auto;width:100%;height:100%}",
      ".qols-studio[data-embedded=\"false\"]{padding:16px;gap:12px;border-radius:var(--dsw-radius-xl);border:0.5px solid var(--dsw-alias-settings-card-stroke);background:var(--dsw-alias-settings-card-fill)}",
      ".qols-studio-shell{display:grid;grid-template-columns:216px minmax(0,1fr);flex:1 1 auto;min-width:0;min-height:0;width:100%}",
      ".qols-studio-nav{display:flex;flex-direction:column;min-width:0;min-height:0;padding:14px 10px;border-right:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}",
      ".qols-studio-tabs{display:flex;flex-direction:column;gap:2px;min-width:0}",
      ".qols-studio-tab{display:flex;align-items:center;gap:9px;width:100%;min-width:0;padding:7px 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xs-13);font-family:var(--dsw-font-family);text-align:left;cursor:pointer;transition:background 120ms ease,color 120ms ease}",
      "@media (hover: hover){.qols-studio-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}",
      ".qols-studio-tab[aria-selected=\"true\"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft),inset 0 0 0 0.5px var(--dsw-alias-border-l3)}",
      ".qols-studio-tab-icon{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;flex:none;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}",
      ".qols-studio-tab-icon svg{width:15px;height:15px;display:block}",
      ".qols-studio-tab[aria-selected=\"true\"] .qols-studio-tab-icon{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-state-business-primary)}",
      ".qols-studio-tab:focus-visible,.qols-studio-button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}",
      ".qols-studio-tab-copy{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}",
      ".qols-studio-tab-label{font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-weight:500;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".qols-studio-tab-hint{font:var(--dsw-font-xxxs-11);font-family:var(--dsw-font-family);line-height:14px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".qols-studio-pane{display:flex;flex-direction:column;min-width:0;min-height:0;flex:1 1 auto}",
      ".qols-studio-head{display:flex;flex-direction:column;align-items:stretch;gap:12px;padding:16px 22px 14px;border-bottom:0.5px solid var(--dsw-alias-border-l1);flex:none;min-width:0}",
      ".qols-studio-heading{display:flex;flex-direction:column;gap:3px;min-width:0;flex:0 0 auto}",
      ".qols-studio-title-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:24px}",
      ".qols-studio-pane-title{margin:0;font:var(--dsw-font-base-strong-16);font-family:var(--dsw-font-family);font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-pane-desc{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-secondary);max-width:72ch}",
      ".qols-studio-head>.qols-feature-title{flex:0 1 auto}",
      ".qols-studio-head-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;min-width:0}",
      ".qols-studio-toolbar{flex:none;width:100%;margin-left:0;justify-content:flex-start}",
      ".qols-studio-chat{white-space:nowrap}",
      ".qols-studio-count{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-3);font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".qols-studio-body{display:flex;flex-direction:column;gap:12px;padding:16px 22px 22px;overflow-y:auto;min-height:0;flex:1 1 auto}",
      ".qols-studio-roots{margin:0;padding:7px 10px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-studio-list{display:flex;flex-direction:column;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);overflow:hidden}",
      ".qols-studio-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 14px;padding:11px 14px;min-width:0;transition:background 120ms ease}",
      ".qols-studio-row+.qols-studio-row{border-top:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-studio-row[data-editing=\"true\"]{align-items:start;background:var(--dsw-alias-bg-layer-2)}",
      "@media (hover: hover){.qols-studio .qols-studio-row:not([data-editing=\"true\"]):hover{background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-studio-item{min-width:0}",
      ".qols-studio-item+.qols-studio-item{border-top:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-studio-detail{display:flex;flex-direction:column;gap:6px;padding:0 14px 12px;min-width:0}",
      ".qols-studio-detail .qols-studio-actions{justify-content:flex-end}",
      ".qols-studio-preview-block{display:flex;flex-direction:column;gap:6px;min-width:0}",
      ".qols-liked-head{display:flex;flex-direction:row;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}",
      ".qols-liked-head-copy{display:flex;flex:1 1 240px;flex-direction:column;gap:4px;min-width:0}",
      ".qols-liked-head .qols-studio-button{flex:0 0 auto}",
      ".qols-liked-list{display:flex;flex-direction:column}",
      ".qols-liked-list .qols-studio-row{padding:12px 0}",
      ".qols-liked-repo{display:inline-flex;align-items:center;gap:4px;max-width:100%;min-width:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-link);text-decoration:none;overflow-wrap:anywhere}",
      "@media (hover: hover){.qols-liked-repo:hover{text-decoration:underline}}",
      "@media (max-width:560px){.qols-liked-list .qols-studio-row{grid-template-columns:minmax(0,1fr)}.qols-liked-list .qols-studio-actions{justify-content:flex-end;flex-wrap:wrap;padding-top:4px}}",
      ".qols-studio-main{display:flex;flex-direction:column;gap:4px;min-width:0}",
      ".qols-studio-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}",
      ".qols-studio-name{font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;min-width:0}",
      ".qols-studio-desc{font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-secondary);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}",
      ".qols-studio-badge{display:inline-flex;align-items:center;flex:none;padding:1px 7px;border:0.5px solid transparent;border-radius:999px;background:color-mix(in srgb,currentColor 10%,transparent);font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary);white-space:nowrap}",
      ".qols-studio-badge[data-source=\"project\"]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent);color:var(--dsw-alias-state-business-primary)}",
      ".qols-studio-badge[data-tone=\"success\"]{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,transparent);color:var(--dsw-alias-state-success-primary)}",
      ".qols-studio-badge[data-tone=\"warn\"]{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 40%,transparent);color:var(--dsw-alias-state-warn-primary)}",
      ".qols-studio-badge[data-tone=\"error\"]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);color:var(--dsw-alias-state-error-primary)}",
      ".qols-studio-hint{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-studio-commands{display:flex;flex-direction:column;gap:12px;min-width:0}",
      ".qols-studio-expert-tip{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2);border-left:3px solid var(--dsw-alias-state-business-primary);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1)}",
      ".qols-studio-expert-tip-title{font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-section{display:flex;flex-direction:column;gap:8px;min-width:0}",
      ".qols-studio-section-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}",
      ".qols-studio-section-title{font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-section-hint{flex:1 1 100%;margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-studio-templates{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
      ".qols-studio-template{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);text-align:left;font-family:var(--dsw-font-family);cursor:pointer;transition:background 120ms ease,border-color 120ms ease}",
      ".qols-studio-template:disabled{opacity:.5;cursor:default}",
      "@media (hover: hover){.qols-studio-template:hover:not(:disabled){border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-studio-template:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}",
      ".qols-studio-template-name{font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-template-desc{font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}",
      ".qols-studio-template-meta{margin-top:2px;font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);line-height:15px;color:var(--dsw-alias-label-tertiary)}",
      ".qols-studio-id{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-studio-error-text{color:var(--dsw-alias-state-error-primary)}",
      ".qols-studio-actions{display:flex;align-items:center;gap:4px;flex:none}",
      ".qols-studio-confirm{font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".qols-studio-button{flex:none;height:32px;padding:0 12px;border:0.5px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);cursor:pointer;transition:background 120ms ease}",
      ".qols-studio-button:disabled{opacity:.4;cursor:default}",
      "@media (hover: hover){.qols-studio-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-studio-button[data-primary=\"true\"]{background:var(--dsw-alias-button-primary-fill);box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}",
      "@media (hover: hover){.qols-studio-button[data-primary=\"true\"]:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}",
      ".qols-studio-button[data-danger=\"true\"]{box-shadow:inset 0 0 0 var(--dsh-hairline-width,0.5px) var(--dsw-alias-state-error-secondary);color:var(--dsw-alias-state-error-primary)}",
      "@media (hover: hover){.qols-studio-button[data-danger=\"true\"]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}}",
      ".qols-studio-row .qols-studio-actions .qols-studio-button{height:26px;padding:0 9px;border-radius:var(--dsw-radius-sm)}",
      ".qols-studio-form{display:flex;flex-direction:column;gap:14px;padding:16px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}",
      ".qols-studio-row>.qols-studio-form{grid-column:1/-1;margin-top:8px;padding:14px;border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1)}",
      ".qols-studio-new-form{margin-bottom:2px}",
      ".qols-studio-form-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-bottom:10px;border-bottom:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-studio-form-title{font:var(--dsw-font-s-strong-14);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-form>.qols-studio-actions{flex-wrap:wrap}",
      ".qols-studio-form-actions{justify-content:flex-end;gap:8px;padding-top:12px;border-top:0.5px solid var(--dsw-alias-border-l1)}",
      ".qols-studio-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}",
      ".qols-studio-field-wide{grid-column:auto}",
      ".qols-studio-checks{display:flex;flex-wrap:wrap;gap:8px 20px;padding:2px 0}",
      ".qols-studio-search{display:flex;align-items:center;gap:6px;flex:1 1 240px;min-width:0;max-width:none;height:32px;padding:0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);transition:border-color 120ms ease}",
      ".qols-studio-search:focus-within{border-color:var(--dsw-alias-state-business-primary)}",
      ".qols-studio-search input{width:100%;min-width:0;height:100%;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);outline:none}",
      ".qols-studio-search input::placeholder{color:var(--dsw-alias-label-tertiary)}",
      ".qols-studio-search svg{width:14px;height:14px;flex:none;display:block}",
      ".qols-studio-field{display:flex;flex-direction:column;gap:6px;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);min-width:0}",
      ".qols-studio-field input,.qols-studio-field textarea,.qols-studio-field select{width:100%;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);padding:0 10px;height:36px;min-height:36px}",
      ".qols-studio-field select{cursor:pointer}",
      ".qols-studio-field input:focus-visible,.qols-studio-field textarea:focus-visible,.qols-studio-field select:focus-visible{outline:none;border-color:var(--dsw-alias-state-business-primary)}",
      ".qols-studio-field input:disabled,.qols-studio-field textarea:disabled,.qols-studio-field select:disabled{opacity:.55;cursor:default}",
      ".qols-studio-field textarea{height:auto;min-height:120px;padding:10px 12px;line-height:18px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;resize:vertical}",
      ".qols-studio-field textarea.qols-studio-textarea-persona{min-height:130px;line-height:19px;font-family:var(--dsw-font-family)}",
      ".qols-studio-field textarea.qols-studio-textarea-compact{min-height:76px;line-height:18px;font-family:var(--dsw-font-family)}",
      ".qols-studio-note{padding:8px 10px;border-radius:var(--dsw-radius-sm)}",
      ".qols-studio-note.qols-dialog-ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,transparent)}",
      ".qols-studio-note.qols-dialog-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent)}",
      ".qols-studio-preview{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto;padding:12px 14px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}",
      ".qols-studio-preview:empty{display:none}",
      ".qols-studio-enabled{display:flex;align-items:center;gap:8px;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);min-width:0}",
      ".qols-studio-enabled input{width:16px;height:16px;margin:0;flex:none;accent-color:var(--dsw-alias-brand-primary)}",
      ".qols-studio-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:28px 16px;border:0.5px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg);text-align:center;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);line-height:18px}",
      ".qols-studio-empty-icon{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary)}",
      ".qols-studio-empty-icon svg{width:17px;height:17px;display:block}",
      ".qols-studio-empty-text{max-width:44ch}",
      ".qols-studio-skeleton{display:flex;flex-direction:column;gap:10px}",
      ".qols-studio-skeleton span{display:block;height:46px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-skeleton)}",
      ".qols-studio-skeleton span:nth-child(2){width:88%}",
      ".qols-studio-skeleton span:nth-child(3){width:70%}",
      ".qols-instruction{display:flex;flex-direction:column;gap:12px;min-height:0;flex:1 1 auto}",
      ".qols-instruction textarea{width:100%;min-height:300px;flex:1 1 auto;resize:none;padding:14px 16px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:19px;tab-size:2}",
      ".qols-instruction textarea:focus{outline:none;border-color:var(--dsw-alias-state-business-primary)}",
      ".qols-instruction-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:2px}",
      ".qols-instruction-foot .qols-studio-hint{flex:1 1 200px}",
      "@media (max-width:760px){.qols-studio-templates{grid-template-columns:repeat(2,minmax(0,1fr))}}",
      "@media (max-width:560px){.qols-studio-templates{grid-template-columns:minmax(0,1fr)}.qols-studio-expert-tip{padding:9px 10px}}",
      ".qols-studio-dialog{width:min(1120px,calc(100vw - 48px));height:clamp(520px,84vh,820px);max-height:calc(100vh - 48px)}",
      ".qols-studio-dialog .qols-dialog-body{padding:0;overflow:hidden;min-height:0;flex:1 1 auto;display:flex}",
      ".qols-studio-dialog-head{align-items:flex-start;gap:12px;padding:18px 14px 16px 22px;border-bottom:0.5px solid var(--dsw-alias-border-l1);flex:none}",
      ".qols-studio-dialog-mark{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:none;border-radius:var(--dsw-radius-md);border:0.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}",
      ".qols-studio-dialog-mark svg{width:18px;height:18px;display:block}",
      ".qols-studio-dialog-heading{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto}",
      ".qols-studio-dialog .qols-dialog-title{font:var(--dsw-font-s-strong-14);font-family:var(--dsw-font-family);font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}",
      ".qols-studio-dialog-subtitle{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-secondary);max-width:76ch}",
      ".qols-studio-dialog-head .qols-dialog-close{margin-top:-2px}",
      "@media (max-width:760px){.qols-studio-dialog{width:calc(100vw - 48px);max-height:calc(100vh - 48px)}.qols-studio-dialog-head{padding:14px 12px 12px 16px}.qols-studio-shell{display:flex;flex-direction:column;max-width:100%}.qols-studio-nav{width:100%;max-width:100%;padding:8px 10px;border-right:0;border-bottom:0.5px solid var(--dsw-alias-border-l1);flex:none}.qols-studio-pane{width:100%;max-width:100%}.qols-studio-tabs{flex-direction:row;flex-wrap:wrap;gap:4px;max-width:100%}.qols-studio-tab{width:auto;flex:1 1 auto;padding:6px 10px;gap:8px}.qols-studio-tab-hint{display:none}.qols-studio-tab-icon{width:24px;height:24px}.qols-studio-head{padding:14px 16px 12px}.qols-studio-body{padding:12px 16px 16px;max-width:100%}.qols-studio-toolbar{width:100%;justify-content:flex-start}.qols-studio-search{flex:1 1 180px}}",
      "@media (max-width:560px){.qols-dialog-overlay{padding:8px}.qols-dialog{width:calc(100vw - 16px)}.qols-studio-dialog{width:calc(100vw - 16px);height:calc(100vh - 16px);max-height:calc(100vh - 16px)}.qols-studio-dialog-subtitle{display:none}.qols-studio-dialog-head{gap:8px;padding:12px}.qols-studio-dialog-mark{width:30px;height:30px}.qols-studio-nav{padding:8px}.qols-studio-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}.qols-studio-tab{width:auto;padding:6px 8px;gap:7px}.qols-studio-tab:last-child{grid-column:1/-1}.qols-studio-head{padding:12px 12px 10px;gap:10px}.qols-studio-toolbar{width:100%;gap:6px}.qols-studio-toolbar .qols-studio-button{flex:1 1 auto}.qols-studio-search{flex:1 1 100%;max-width:none}.qols-studio-body{padding:10px 12px 14px}.qols-studio-row{grid-template-columns:minmax(0,1fr);gap:8px;padding:10px 12px}.qols-studio-row .qols-studio-actions{justify-content:flex-end;flex-wrap:wrap}.qols-studio-form-grid{grid-template-columns:minmax(0,1fr)}.qols-studio-form{padding:12px}.qols-studio-row>.qols-studio-form{margin-top:4px;padding:12px}.qols-studio-form-actions{flex-wrap:wrap}.qols-studio-form-actions .qols-studio-button{flex:1 1 auto}}",
      ".qols-release-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:28px}",
      ".qols-release-head>.qols-feature-title{flex:1 1 180px}",
      ".qols-release-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:none;max-width:100%}",
      ".qols-feature-edit:disabled{opacity:.4;cursor:default}",
      "@media (hover: hover){.qols-feature-edit:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}",
      ".qols-release-source{display:inline-flex;align-items:center;gap:4px;min-width:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);text-decoration:none;white-space:nowrap}",
      "@media (hover: hover){.qols-release-source:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}}",
      ".qols-release-summary{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}",
      ".qols-release-chip{display:inline-flex;align-items:baseline;gap:5px;min-width:0;max-width:100%;padding:2px 8px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}",
      ".qols-release-chip-label{font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);letter-spacing:.03em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);white-space:nowrap}",
      ".qols-release-chip-value{font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}",
      ".qols-release-view{display:flex;flex-direction:column;gap:10px;min-width:0}",
      ".qols-release-picker{display:flex;flex-direction:column;gap:5px;min-width:0}",
      ".qols-release-picker-label{font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);letter-spacing:.03em;text-transform:uppercase;line-height:14px;color:var(--dsw-alias-label-tertiary)}",
      ".qols-release-select-wrap{position:relative;display:flex;align-items:center;min-width:0}",
      ".qols-release-select{-webkit-appearance:none;appearance:none;width:100%;height:36px;min-width:0;padding:0 34px 0 10px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-weight:500;text-overflow:ellipsis;cursor:pointer}",
      "@media (hover: hover){.qols-release-select:hover{border-color:var(--dsw-alias-border-l4)}}",
      ".qols-release-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}",
      ".qols-release-select-chevron{position:absolute;right:10px;top:50%;transform:translateY(-50%);display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-tertiary);pointer-events:none}",
      ".qols-release-select-chevron svg{width:14px;height:14px;display:block}",
      ".qols-release-main{display:flex;flex-direction:column;gap:4px;min-width:0}",
      ".qols-release-title-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}",
      ".qols-release-tag{font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;min-width:0}",
      ".qols-release-sub{display:flex;align-items:baseline;gap:4px 8px;flex-wrap:wrap;min-width:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:17px;color:var(--dsw-alias-label-tertiary)}",
      ".qols-release-name{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;min-width:0}",
      ".qols-release-date{white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".qols-release-body{display:flex;flex-direction:column;gap:12px;min-width:0;padding:12px 14px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}",
      ".qols-release-selected-head{display:flex;flex-direction:column;gap:4px;min-width:0}",
      ".qols-release-body-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0}",
      ".qols-release-lang{display:inline-flex;align-items:center;gap:2px;padding:2px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2)}",
      ".qols-release-lang-button{height:24px;padding:0 9px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxxs-strong-11);font-family:var(--dsw-font-family);cursor:pointer}",
      "@media (hover: hover){.qols-release-lang-button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}",
      ".qols-release-lang-button[aria-pressed=\"true\"]{background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary)}",
      ".qols-release-link{display:inline-flex;align-items:center;gap:4px;min-width:0;font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-weight:500;color:var(--dsw-alias-link);text-decoration:none;overflow-wrap:anywhere}",
      "@media (hover: hover){.qols-release-link:hover{text-decoration:underline}}",
      ".qols-release-notes{max-height:360px;overflow:auto;min-width:0;padding:12px 14px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);line-height:19px;overflow-wrap:anywhere}",
      ".qols-release-h{margin:12px 0 6px;font:var(--dsw-font-xs-strong-13);font-family:var(--dsw-font-family);font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".qols-release-notes>.qols-release-h:first-child{margin-top:0}",
      ".qols-release-p{margin:0 0 8px}",
      ".qols-release-ul,.qols-release-ol{margin:0 0 8px;padding-left:18px}",
      ".qols-release-li{margin:0 0 4px}",
      ".qols-release-notes>.qols-release-p:last-child,.qols-release-notes>.qols-release-ul:last-child,.qols-release-notes>.qols-release-ol:last-child{margin-bottom:0}",
      ".qols-release-strong{font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".qols-release-code{padding:1px 4px;border-radius:var(--dsw-radius-xs);background:var(--dsw-alias-bg-layer-3);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:16px;color:var(--dsw-alias-label-primary)}",
      ".qols-release-pre{margin:0 0 8px;max-width:100%;overflow:auto;padding:10px 12px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:17px;white-space:pre;color:var(--dsw-alias-label-secondary)}",
      ".qols-release-notes a{color:var(--dsw-alias-link);text-decoration:none;overflow-wrap:anywhere}",
      "@media (hover: hover){.qols-release-notes a:hover{text-decoration:underline}}",
      ".qols-release-no-notes{margin:0;font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);color:var(--dsw-alias-label-tertiary)}",
      "@media (max-width:560px){.qols-release-actions{width:100%}.qols-release-actions .qols-feature-edit{flex:1 1 auto}.qols-release-select{height:40px}.qols-release-body{padding:10px 12px}.qols-release-notes{max-height:300px;padding:10px 12px}}",
      ".qols-agent-picker{position:relative;display:inline-flex;align-items:center;min-width:0}",
      ".qols-agent-trigger{display:inline-flex;align-items:center;gap:5px;height:26px;max-width:210px;padding:0 6px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-strong-12);font-family:var(--dsw-font-family);font-weight:500;cursor:pointer}",
      ".qols-agent-trigger:hover,.qols-agent-trigger[aria-expanded=\"true\"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
      ".qols-agent-trigger:disabled{opacity:.5;cursor:default}",
      ".qols-agent-trigger:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}",
      ".qols-agent-trigger-icon,.qols-agent-trigger-chevron{flex:none;display:inline-flex;align-items:center;justify-content:center}",
      ".qols-agent-trigger-chevron{transition:transform .12s ease;opacity:.9}",
      ".qols-agent-trigger[aria-expanded=\"true\"] .qols-agent-trigger-chevron{transform:rotate(180deg)}",
      ".qols-agent-trigger-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".qols-agent-error{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--dsw-font-xxxs-11);font-family:var(--dsw-font-family);color:var(--dsw-alias-state-error-primary)}",
      ".qols-agent-menu{position:absolute;left:0;bottom:calc(100% + 6px);z-index:80;display:flex;flex-direction:column;gap:2px;width:min(280px,calc(100vw - 16px));min-width:0;max-height:min(420px,calc(100vh - 24px));overflow-y:auto;padding:6px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent);box-sizing:border-box;font-family:var(--dsw-font-family)}",
      "@supports (anchor-name:--qols-agent){.qols-agent-menu{position:fixed;left:max(8px,min(anchor(left),calc(100vw - min(280px,100vw - 16px) - 8px)));bottom:calc(anchor(top) + 6px)}}",
      ".qols-agent-menu *{box-sizing:border-box}",
      ".qols-agent-menu-title{padding:5px 8px 2px;font:var(--dsw-font-xxxs-11);font-family:var(--dsw-font-family);font-weight:500;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}",
      ".qols-agent-menu-item{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:5px 8px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xxs-12);font-family:var(--dsw-font-family);text-align:left;cursor:pointer}",
      ".qols-agent-menu-item:hover:not(:disabled),.qols-agent-menu-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}",
      ".qols-agent-menu-item:focus-visible{box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l3)}",
      ".qols-agent-menu-item[data-selected=\"true\"]{background:var(--dsw-alias-bg-layer-3)}",
      ".qols-agent-menu-item:disabled{opacity:.55;cursor:default}",
      ".qols-agent-menu-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}",
      ".qols-agent-menu-copy{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}",
      ".qols-agent-menu-name{display:flex;align-items:center;gap:6px;min-width:0;font-weight:500;overflow-wrap:anywhere}",
      ".qols-agent-menu-hint{font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-agent-menu-sublabel{margin:0 8px 3px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}",
      ".qols-agent-menu-check{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:var(--dsw-alias-brand-primary)}",
      ".qols-agent-menu-badge{flex:none;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--dsw-alias-state-error-primary);font-size:10px;line-height:14px;font-weight:500}",
      ".qols-agent-menu-note{margin:4px 4px 2px;padding:7px 8px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}",
      "@media (max-width:560px){.qols-agent-trigger{max-width:150px}.qols-agent-menu{min-width:0}}",
      ".qols-row-glyph{display:inline-flex;align-items:center;justify-content:center}",
      "button[data-qols-row=\"true\"]{flex:none}",
      "button[data-qols-row=\"true\"][data-qols-open=\"true\"]{background-color:var(--dsw-alias-interactive-bg-hover)}",
      "button[data-qols-row=\"true\"] svg{display:block}",
      "button[data-qols-row=\"true\"]:focus-visible{outline:none;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l3)}",
    ].join('\n')

    function english(key) {
      return DICTS.en[key] !== undefined ? DICTS.en[key] : key
    }

    let t = english
    /** Set by `apply`: opens a new Session with a draft prompt, when DSH offers the service. */
    let studioChat = null

    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    /** Case-insensitive substring filter over the caller's searchable fields. */
    function searchFilter(items, query, fields) {
      const needle = String(query ?? '').trim().toLowerCase()
      if (needle === '') return items
      return items.filter((item) => fields(item).some((value) => String(value ?? '').toLowerCase().includes(needle)))
    }

    function ensureStyle() {
      let tag = document.getElementById('qols-style')
      if (tag === null) {
        tag = document.createElement('style')
        tag.id = 'qols-style'
        document.head.appendChild(tag)
      }
      tag.textContent = CSS
    }

    async function getJson(path) {
      const response = await fetch(path, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    }

    async function postJson(path, body) {
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) {
        const detail = payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`
        throw new Error(detail)
      }
      return payload
    }

    /** Traps focus in an open modal and restores it to the opener on close. */
    function useModalFocus(active, onClose) {
      const panel = React.useRef(null)
      React.useEffect(() => {
        if (active !== true) return undefined
        const opener = document.activeElement
        const node = panel.current
        const focusables = () => node === null
          ? []
          : Array.from(node.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'))
            .filter((item) => item.disabled !== true)
        const first = focusables()[0]
        if (node !== null && typeof node.focus === 'function') node.focus()
        else if (first !== undefined) first.focus()
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        function onKey(event) {
          if (event.key === 'Escape') { onClose(); return }
          if (event.key !== 'Tab' || node === null) return
          const items = focusables()
          if (items.length === 0) return
          const head = items[0]
          const tail = items[items.length - 1]
          if (event.shiftKey === true && document.activeElement === head) {
            event.preventDefault()
            tail.focus()
          } else if (event.shiftKey === true && document.activeElement === node) {
            event.preventDefault()
            tail.focus()
          } else if (event.shiftKey !== true && document.activeElement === tail) {
            event.preventDefault()
            head.focus()
          }
        }
        window.addEventListener('keydown', onKey)
        return () => {
          window.removeEventListener('keydown', onKey)
          document.body.style.overflow = previousOverflow
          if (opener !== null && typeof opener.focus === 'function') opener.focus()
        }
      }, [active])
      return panel
    }

    /** Row-level delete confirmation: Escape cancels, the row stays on failure. */
    function useConfirmKey() {
      const [key, setKey] = React.useState('')
      React.useEffect(() => {
        if (key === '') return undefined
        const onKeyDown = (event) => { if (event.key === 'Escape') setKey('') }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [key])
      return [key, setKey]
    }

    function RowActions(props) {
      const { busy, confirming, onAsk, onCancel, onDelete, onEdit } = props
      const cancelRef = React.useRef(null)
      React.useEffect(() => {
        if (confirming === true && cancelRef.current !== null) cancelRef.current.focus()
      }, [confirming])
      if (confirming === true) {
        return h('span', { className: 'qols-studio-actions' },
          h('span', { className: 'qols-studio-confirm' }, t('studioConfirmShort')),
          h('button', { type: 'button', className: 'qols-studio-button', ref: cancelRef, disabled: busy, onClick: onCancel }, t('studioCancel')),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-danger': 'true',
            disabled: busy,
            onClick: onDelete,
          }, t('studioDelete')),
        )
      }
      return h('span', { className: 'qols-studio-actions' },
        typeof onEdit === 'function'
          ? h('button', { type: 'button', className: 'qols-studio-button', disabled: busy, onClick: onEdit }, t('studioEdit'))
          : null,
        h('button', { type: 'button', className: 'qols-studio-button', disabled: busy, onClick: onAsk }, t('studioDelete')),
      )
    }

    const DIAG_LABELS = {
      ok: 'diagOk',
      degraded: 'diagDegraded',
      failed: 'diagFailedState',
      unregistered: 'diagUnregistered',
    }

    function diagLabel(state) {
      return t(DIAG_LABELS[state] ?? 'diagUnregistered')
    }

    function money(amount, currency) {
      const value = Number(amount)
      if (!Number.isFinite(value)) return '—'
      const body = value.toFixed(Math.abs(value) < 100 ? 4 : 2)
      if (currency === 'CNY') return `¥${body}`
      if (currency === 'USD') return `$${body}`
      return `${body} ${currency}`
    }

    function compactTokens(value) {
      const number = Number(value)
      if (!Number.isFinite(number) || number <= 0) return '0'
      if (number >= 1e6) return `${(number / 1e6).toFixed(1)}M`
      if (number >= 1e3) return `${(number / 1e3).toFixed(1)}K`
      return String(Math.round(number))
    }

    function clockOf(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    }

    function countdownTo(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const minutes = Math.max(0, Math.round((date.getTime() - Date.now()) / 60000))
      if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
      return `${minutes}m`
    }

    /**
     * The wallet the card shows: a topped-up balance with money in it first, then
     * any positive wallet, then the grant. At startup the grant wallet often
     * reports 0 while the real topped-up balance is already available.
     */
    function balanceLabel(balance) {
      if (balance === null || typeof balance !== 'object') return null
      if (balance.state !== 'ready' || !Array.isArray(balance.wallets) || balance.wallets.length === 0) return null
      const wallets = balance.wallets.filter((wallet) => wallet !== null && typeof wallet === 'object')
      if (wallets.length === 0) return null
      const positive = wallets.filter((wallet) => Number(wallet.amount) > 0)
      const topup = positive.find((wallet) => wallet.kind === 'topup')
      const wallet = topup ?? positive[0] ?? wallets[0]
      return { text: money(wallet.amount, wallet.currency), wallet }
    }

    /**
     * Sidebar footer card: today's cost and tokens, wallet balance and the peak
     * phase with a countdown. Polls the host every 5 s and on tab visibility.
     * While enabled it hides the cost-meter footer by setting a body class.
     */
    function UsageCard() {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState('')
      const [graceOver, setGraceOver] = React.useState(false)

      React.useEffect(() => {
        let cancelled = false
        let timer = null
        async function tick() {
          let delay = 5000
          try {
            const payload = await getJson(USAGE_STATUS)
            if (cancelled) return
            setData(payload)
            setError('')
            // Until the wallet is known, poll faster: the host can only answer
            // once the account service is mounted, and this is what makes the
            // two money rows appear together instead of five seconds apart.
            const wallet = payload !== null && typeof payload === 'object' && payload.balance !== null && typeof payload.balance === 'object'
              ? payload.balance
              : null
            if (wallet !== null && wallet.state === 'unknown') delay = 1000
          } catch (failure) {
            if (!cancelled) setError(messageOf(failure))
          }
          if (!cancelled) timer = window.setTimeout(() => { void tick() }, delay)
        }
        void tick()
        const onVisible = () => { if (document.hidden !== true) void tick() }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          cancelled = true
          if (timer !== null) window.clearTimeout(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [])

      // If the account never arrives (signed-out install, no account service),
      // stop holding Today back after a few seconds: a lone row is better than
      // no row at all.
      React.useEffect(() => {
        const timer = window.setTimeout(() => setGraceOver(true), 6_000)
        return () => window.clearTimeout(timer)
      }, [])

      React.useEffect(() => {
        const settings = data !== null && data.settings !== null && typeof data.settings === 'object' ? data.settings : null
        const hide = data !== null && data.enabled === true && settings !== null && settings.hideCostMeter === true
        document.body.classList.toggle('qols-hide-cost-meter', hide)
        return () => document.body.classList.remove('qols-hide-cost-meter')
      }, [data])

      React.useEffect(() => subscribeUsageSettings((next) => {
        setData((current) => current !== null && typeof current === 'object'
          ? { ...current, settings: next }
          : current)
      }), [])

      if (data === null) {
        if (error !== '') return null
        return h('div', { className: 'qols-usage', 'aria-hidden': 'true' },
          h('div', { className: 'qols-usage-skeleton' }, h('span', null), h('span', null), h('span', null)),
        )
      }
      if (data.enabled !== true) return null

      const today = data.today !== null && typeof data.today === 'object' ? data.today : {}
      const tokens = today.tokens !== null && typeof today.tokens === 'object' ? today.tokens : {}
      const peak = data.peak !== null && typeof data.peak === 'object' ? data.peak : {}
      const settings = data.settings !== null && typeof data.settings === 'object' ? data.settings : {}
      const isPeak = peak.phase === 'peak'
      const weekend = peak.weekend === true
      const holiday = peak.holiday === true
      const phaseClass = isPeak ? 'peak' : weekend || holiday ? 'weekend' : 'off'
      // The rail is one local day. The host sends exact segments and the
      // fraction already elapsed, so the marker is time of day, not phase progress.
      const day = peak.day !== null && typeof peak.day === 'object' ? peak.day : null
      const dayStart = day !== null ? Date.parse(day.startAt) : NaN
      const dayEnd = day !== null ? Date.parse(day.endAt) : NaN
      const daySpan = dayEnd - dayStart
      const elapsed = day !== null && daySpan > 0
        ? Math.min(1, Math.max(0, Number(day.percent ?? 0)))
        : 0
      const markerLeft = `${(Math.min(0.995, Math.max(0.005, elapsed)) * 100).toFixed(1)}%`
      const segments = day !== null && daySpan > 0 && Array.isArray(day.segments)
        ? day.segments.map((segment, index) => {
          const start = Date.parse(segment.startAt)
          const end = Date.parse(segment.endAt)
          if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
          const left = Math.min(1, Math.max(0, (start - dayStart) / daySpan))
          const right = Math.min(1, Math.max(0, (end - dayStart) / daySpan))
          return {
            key: `${String(segment.startAt)}-${index}`,
            peak: segment.peak === true,
            left: `${(left * 100).toFixed(3)}%`,
            width: `${((right - left) * 100).toFixed(3)}%`,
          }
        }).filter((segment) => segment !== null && Number.parseFloat(segment.width) > 0)
        : []
      const balance = balanceLabel(data.balance)
      const balanceState = data.balance !== null && typeof data.balance === 'object' && typeof data.balance.state === 'string'
        ? data.balance.state
        : 'unknown'
      // Today and Balance share one row, so they must arrive together. While the
      // wallet is still unknown (startup, account service not mounted yet) the
      // whole row waits; after the grace period a lone Today is better than
      // nothing.
      const holdMoney = balanceState === 'unknown' && !graceOver
      const showAmounts = settings.showAmounts !== false
      const warnBelow = Number(settings.balanceWarnBelow ?? 0)
      const low = balance !== null && warnBelow > 0 && balance.wallet.amount < warnBelow
      const phaseLabel = isPeak ? t('usagePeak') : holiday ? t('usageHoliday') : weekend ? t('usageWeekend') : t('usageOffPeak')
      const nextLabel = isPeak ? t('usageOffPeak') : t('usagePeak')
      const allDayOff = weekend || holiday || peak.hasWindows === false
      const chip = allDayOff
        ? weekend || holiday
          ? `${phaseLabel} · ${t('usageOffPeak')} ${t('usageAllDay')}`
          : `${phaseLabel} · ${t('usageAllDay')}`
        : `${phaseLabel} · ${nextLabel} ${t('usageIn')} ${countdownTo(peak.untilAt)}`
      const models = showAmounts && Array.isArray(today.models) ? today.models : []
      const details = models.map((row) => `${row.model}: ${money(row.cost, 'USD')} · ${compactTokens(row.tokens)}`)
      if (settings.showTokens === true) details.push(`${compactTokens(tokens.total)} ${t('usageTokens')}`)
      const title = error !== ''
        ? `${t('usageUnavailable')}: ${error}`
        : details.length > 0
          ? details.join('\n')
          : Number(today.calls ?? 0) > 0 ? t('usageHidden') : t('usageEmpty')

      return h('div', { className: 'qols-usage', title },
        showAmounts && !holdMoney
          ? h('div', { className: 'qols-usage-row' },
            h('div', { className: 'qols-usage-pair' },
              h('span', { className: 'qols-usage-label' }, t('usageToday')),
              h('span', { className: 'qols-usage-value' }, money(Number(today.cost ?? 0), 'USD')),
            ),
            balance !== null
              ? h('div', { className: 'qols-usage-pair' },
                h('span', { className: 'qols-usage-label' }, t('usageBalance')),
                h('span', { className: 'qols-usage-value', title: low ? t('usageLow') : undefined }, low ? `${balance.text} ⚠` : balance.text),
              )
              : null,
          )
          : null,
        h('div', { className: `qols-peak ${phaseClass}` },
          h('div', { className: 'qols-peak-rail' },
            h('div', { className: 'qols-peak-track' },
              segments.map((segment) => h('span', {
                key: segment.key,
                className: `qols-peak-segment ${segment.peak ? 'qols-peak-high' : 'qols-peak-low'}`,
                style: { left: segment.left, width: segment.width },
              })),
            ),
            h('div', { className: 'qols-peak-marker', style: { left: markerLeft } }),
          ),
          h('span', { className: 'qols-peak-chip' }, chip),
        ),
      )
    }

    /**
     * Per-turn cost line, registered into the chat turn tail.
     *
     * The tail exists only for a turn that has closed, and `props.turn` is that
     * turn's `TurnLocation`, so `props.turn.turn` is the number the chat renders
     * and the number the host recorded in its ledger. Fetching that exact turn is
     * what makes the line belong to the message above it; polling "the current
     * turn" would show the next request instead. One fetch per (session, turn),
     * cached, so a reload lists history without a request per message.
     */
    const turnCostCache = new Map()

    function TurnCost(props) {
      const sessionId = props !== null && typeof props === 'object' && typeof props.sessionId === 'string' ? props.sessionId : ''
      const turnNumber = props !== null && typeof props === 'object' && props.turn !== null && typeof props.turn === 'object'
        ? Number(props.turn.turn)
        : NaN
      const key = Number.isFinite(turnNumber) && turnNumber > 0 && sessionId !== '' ? `${sessionId}:${turnNumber}` : null
      const [data, setData] = React.useState(() => (key === null ? null : turnCostCache.get(key) ?? null))

      React.useEffect(() => {
        if (key === null) {
          setData(null)
          return undefined
        }
        if (turnCostCache.has(key)) {
          setData(turnCostCache.get(key))
          return undefined
        }
        let cancelled = false
        const suffix = `?sessionId=${encodeURIComponent(sessionId)}&turn=${turnNumber}`
        getJson(`${USAGE_TURN}${suffix}`).then((payload) => {
          if (cancelled) return
          const value = payload !== null && typeof payload === 'object' && payload.ok === true ? payload : null
          turnCostCache.set(key, value)
          setData(value)
        }).catch(() => {
          if (!cancelled) setData(null)
        })
        return () => {
          cancelled = true
        }
      }, [key, sessionId, turnNumber])

      if (data === null || data === undefined) return null
      if (Number(data.calls) === 0) return null
      const calls = Array.isArray(data.recent) ? data.recent : []
      const tokens = data.tokens !== null && typeof data.tokens === 'object' ? data.tokens : {}
      return h('details', { className: 'qols-turn', 'data-qols-turn': String(data.turn) },
        h('summary', null, `${t('usageTurn')} ≈ ${money(data.cost, 'USD')} · ${Number(data.calls)} ${t('usageCalls')}`),
        h('div', { className: 'qols-turn-body' },
          h('div', null,
            `${compactTokens(tokens.total)} ${t('usageTokens')} · in ${compactTokens(tokens.input)} · out ${compactTokens(tokens.output)} · cache ${compactTokens(Number(tokens.cacheRead ?? 0) + Number(tokens.cacheWrite ?? 0))}`,
          ),
          calls.map((call, index) => h('div', { key: `${String(call.at)}-${index}`, className: 'qols-turn-call' },
            `${clockOf(call.at)} · ${String(call.model ?? '')} · ${money(call.cost, 'USD')} · ${compactTokens(call.tokens !== null && typeof call.tokens === 'object' ? call.tokens.total : 0)}`,
          )),
        ),
      )
    }

    const AGENT_PRESET_KEYS = {
      standard: 'agentPickerPresetStandard',
      ptc: 'agentPickerPresetPtc',
      chat: 'agentPickerPresetChat',
      minimal: 'agentPickerPresetMinimal',
      cordis: 'agentPickerPresetCordis',
    }

    function useNoSessions(selector) {
      return selector({ byId: {} })
    }

    function agentMenuGlyph(kind, size) {
      const common = {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }
      if (kind === 'check') return h('svg', common, h('path', { d: 'M3.2 8.4l3 3 6.4-7' }))
      if (kind === 'chevron') return h('svg', common, h('path', { d: 'M4 6l4 4 4-4' }))
      if (kind === 'none') return h('svg', common, h('circle', { cx: 8, cy: 8, r: 5.5 }), h('path', { d: 'M4.4 11.6l7.2-7.2' }))
      if (kind === 'preset') return h('svg', common, h('path', { d: 'M8 2.2l1.5 3.5 3.8.5-2.8 2.6.7 3.8L8 10.7l-3.2 1.9.7-3.8-2.8-2.6 3.8-.5z' }))
      return h('svg', common, h('circle', { cx: 8, cy: 5.5, r: 2.5 }), h('path', { d: 'M3 13.5c.6-2.4 2.5-3.6 5-3.6s4.4 1.2 5 3.6' }))
    }

    function agentPresetDisplayName(preset) {
      if (preset !== null && typeof preset === 'object' && typeof preset.name === 'string' && preset.name !== '') return preset.name
      const id = preset !== null && typeof preset === 'object' && typeof preset.id === 'string' ? preset.id : ''
      const key = AGENT_PRESET_KEYS[id]
      return key !== undefined ? t(key) : id
    }

    /**
     * Composer agent selector. The built-in DSH chip hides once a chat has
     * started, so QoLs offers its own menu in the composer row: the default
     * "No agent" mode (DSH default preset), the user's custom experts and the
     * remaining DSH presets. A personal expert is attached to the current
     * session and injected on every turn without opening a new chat; built-in
     * DSH presets keep the registry lock rule and open a new chat on a started
     * chat.
     */
    function QolsAgentPicker(props) {
      const sessionId = props !== null && typeof props === 'object' && typeof props.sessionId === 'string' ? props.sessionId : ''
      const sessionsHook = props !== null && typeof props === 'object' && typeof props.useSessions === 'function' ? props.useSessions : useNoSessions
      const sessionToken = sessionsHook((sessions) => {
        if (sessions === null || typeof sessions !== 'object' || sessions.byId === null || typeof sessions.byId !== 'object') return ''
        const session = sessions.byId[sessionId]
        if (session === null || typeof session !== 'object') return ''
        const values = session.projectionValues !== null && typeof session.projectionValues === 'object' ? session.projectionValues : {}
        const preset = typeof values.agentPreset === 'string' ? values.agentPreset : ''
        const blank = values.sessionListMetadata !== null && typeof values.sessionListMetadata === 'object' && values.sessionListMetadata.blank === true ? '1' : '0'
        const selectable = values.agentPresetSelectable === false ? '0' : '1'
        return preset + String.fromCharCode(1) + blank + String.fromCharCode(1) + selectable
      })
      let sessionPreset = ''
      let isKnownSession = false
      let sessionBlank = false
      let sessionSelectable = true
      if (typeof sessionToken === 'string' && sessionToken !== '') {
        const parts = sessionToken.split(String.fromCharCode(1))
        sessionPreset = parts[0] !== undefined ? parts[0] : ''
        isKnownSession = true
        sessionBlank = parts[1] === '1'
        sessionSelectable = parts[2] !== '0'
      }
      const [data, setData] = React.useState(null)
      const [open, setOpen] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const rootRef = React.useRef(null)
      const triggerRef = React.useRef(null)
      const menuRef = React.useRef(null)

      React.useEffect(() => {
        let cancelled = false
        getJson(STUDIO_AGENTS_ROUTE).then((payload) => {
          if (cancelled) return
          if (payload !== null && typeof payload === 'object' && payload.ok !== false) setData(payload)
        }).catch((failure) => {
          if (!cancelled) setError(failure !== null && typeof failure === 'object' && typeof failure.message === 'string' ? failure.message : '')
        })
        return () => { cancelled = true }
      }, [])

      React.useEffect(() => {
        if (open !== true) return undefined
        let cancelled = false
        getJson(STUDIO_AGENTS_ROUTE).then((payload) => {
          if (cancelled) return
          if (payload !== null && typeof payload === 'object' && payload.ok !== false) {
            setData(payload)
            setError('')
          }
        }).catch((failure) => {
          if (!cancelled) setError(failure !== null && typeof failure === 'object' && typeof failure.message === 'string' ? failure.message : '')
        })
        return () => { cancelled = true }
      }, [open])

      React.useEffect(() => {
        if (open !== true) return undefined
        function onPointerDown(event) {
          const root = rootRef.current
          if (root !== null && typeof root === 'object' && typeof root.contains === 'function' && event.target !== null && typeof event.target === 'object' && root.contains(event.target)) return
          setOpen(false)
        }
        function onKeyDown(event) {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          setOpen(false)
          const trigger = triggerRef.current
          if (trigger !== null && typeof trigger === 'object' && typeof trigger.focus === 'function') trigger.focus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      React.useEffect(() => {
        if (open !== true) return
        const menu = menuRef.current
        if (menu === null || typeof menu !== 'object' || typeof menu.querySelector !== 'function') return
        const target = menu.querySelector('[role="menuitemradio"][aria-checked="true"]:not([disabled])') || menu.querySelector('[role="menuitemradio"]:not([disabled])')
        if (target !== null && typeof target === 'object' && typeof target.focus === 'function') {
          try { target.focus() } catch { /* focus is best-effort */ }
        }
      }, [open, data])

      const payload = data !== null && typeof data === 'object' ? data : null
      const presets = payload !== null && Array.isArray(payload.presets)
        ? payload.presets.filter((preset) => preset !== null && typeof preset === 'object' && typeof preset.id === 'string' && preset.id !== '')
        : []
      const managed = payload !== null && Array.isArray(payload.managed)
        ? payload.managed.filter((agent) => agent !== null && typeof agent === 'object' && typeof agent.id === 'string' && agent.id !== '')
        : []
      const defaultPreset = presets.find((preset) => preset.isDefault === true)
      const defaultId = payload !== null && typeof payload.defaultId === 'string' && payload.defaultId !== ''
        ? payload.defaultId
        : (defaultPreset !== undefined ? defaultPreset.id : '')
      const defaultRow = presets.find((preset) => preset.id === defaultId)
      const defaultBroken = defaultRow !== undefined && defaultRow.broken !== undefined && defaultRow.broken !== null && defaultRow.broken !== false ? String(defaultRow.broken || t('agentPickerFailedBadge')) : ''
      const managedIds = new Set(managed.map((agent) => agent.id))
      const currentId = sessionPreset !== '' ? sessionPreset : defaultId
      const activeExpert = payload !== null && payload.sessionExpert !== null && typeof payload.sessionExpert === 'object' && typeof payload.sessionExpert.id === 'string' && payload.sessionExpert.id !== ''
        ? payload.sessionExpert
        : null
      const activeExpertId = activeExpert !== null ? activeExpert.id : ''
      const activeExpertName = activeExpert !== null
        ? (typeof activeExpert.name === 'string' && activeExpert.name !== '' ? activeExpert.name : activeExpert.id)
        : ''
      const locked = isKnownSession && (sessionBlank !== true || sessionSelectable !== true)
      const needsNewChat = locked || isKnownSession !== true

      function selectionLabel(id) {
        if (id === '' || id === defaultId) return t('agentPickerNone')
        const agent = managed.find((entry) => entry.id === id)
        if (agent !== undefined) return typeof agent.name === 'string' && agent.name !== '' ? agent.name : agent.id
        const preset = presets.find((entry) => entry.id === id)
        if (preset !== undefined) return agentPresetDisplayName(preset)
        const key = AGENT_PRESET_KEYS[id]
        return key !== undefined ? t(key) : id
      }

      function presetRows() {
        return presets
          .filter((preset) => preset.id !== defaultId && managedIds.has(preset.id) !== true)
          .map((preset) => {
            const broken = preset.broken !== undefined && preset.broken !== null && preset.broken !== false
            return {
              key: 'preset:' + preset.id,
              kind: 'preset',
              id: preset.id,
              label: agentPresetDisplayName(preset),
              hint: broken ? String(preset.broken || t('agentPickerFailedBadge')) : (typeof preset.description === 'string' && preset.description !== '' ? preset.description : ''),
              disabled: broken,
              badge: broken ? t('agentPickerFailedBadge') : '',
              error: broken ? String(preset.broken || '') : '',
              icon: 'preset',
            }
          })
      }

      function managedRows() {
        return managed.map((agent) => {
          const registration = agent.registration !== null && typeof agent.registration === 'object' ? agent.registration : null
          const failed = registration !== null && registration.state === 'failed'
          const errorText = failed ? (typeof registration.error === 'string' && registration.error !== '' ? registration.error : t('agentPickerFailedBadge')) : ''
          return {
            key: 'managed:' + agent.id,
            kind: 'managed',
            id: agent.id,
            label: typeof agent.name === 'string' && agent.name !== '' ? agent.name : agent.id,
            hint: failed ? errorText : (typeof agent.description === 'string' && agent.description !== '' ? agent.description : agent.id),
            disabled: failed,
            badge: failed ? t('agentPickerFailedBadge') : '',
            error: errorText,
            icon: 'agent',
          }
        })
      }

      function noneRow() {
        const disabled = activeExpert === null && (defaultId === '' || defaultBroken !== '')
        return {
          key: 'none',
          kind: 'none',
          id: defaultId,
          label: t('agentPickerNone'),
          hint: activeExpert !== null ? t('agentPickerNoneClearHint') : (defaultBroken !== '' ? defaultBroken : t('agentPickerNoneHint')),
          disabled,
          badge: '',
          error: activeExpert !== null ? '' : defaultBroken,
          icon: 'none',
        }
      }

      const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, '-')
      const anchorName = '--qols-agent-' + (safeSession !== '' ? safeSession : 'local')

      async function choose(option) {
        if (busy === true || option.disabled === true) return
        const clearExpert = option.kind === 'none' && activeExpert !== null
        if (option.id === '' && clearExpert !== true) return
        setOpen(false)
        setError('')
        if (option.kind === 'managed' && activeExpertId === option.id) return
        if (activeExpert === null && option.kind !== 'managed' && isKnownSession === true && option.id === currentId) return
        setBusy(true)
        try {
          if (option.kind === 'managed') {
            if (props === null || typeof props !== 'object' || typeof props.setExpert !== 'function') throw new Error(t('agentPickerSelectFailed'))
            const result = await props.setExpert(option.id)
            if (result === null || typeof result !== 'object' || result.ok !== true) {
              throw new Error(result !== null && typeof result === 'object' && typeof result.error === 'string' && result.error !== '' ? result.error : t('agentPickerSelectFailed'))
            }
            const expert = result.expert !== null && typeof result.expert === 'object' && typeof result.expert.id === 'string'
              ? result.expert
              : { id: option.id, name: option.label, description: '' }
            setData((current) => current !== null && typeof current === 'object' ? { ...current, sessionExpert: expert } : current)
            return
          }
          if (clearExpert === true) {
            if (props === null || typeof props !== 'object' || typeof props.setExpert !== 'function') throw new Error(t('agentPickerSelectFailed'))
            const result = await props.setExpert(null)
            if (result === null || typeof result !== 'object' || result.ok !== true) {
              throw new Error(result !== null && typeof result === 'object' && typeof result.error === 'string' && result.error !== '' ? result.error : t('agentPickerSelectFailed'))
            }
            setData((current) => current !== null && typeof current === 'object' ? { ...current, sessionExpert: null } : current)
            return
          }
          if (option.kind === 'preset' && activeExpert !== null && needsNewChat !== true) {
            if (props === null || typeof props !== 'object' || typeof props.setExpert !== 'function') throw new Error(t('agentPickerSelectFailed'))
            const cleared = await props.setExpert(null)
            if (cleared === null || typeof cleared !== 'object' || cleared.ok !== true) {
              throw new Error(cleared !== null && typeof cleared === 'object' && typeof cleared.error === 'string' && cleared.error !== '' ? cleared.error : t('agentPickerSelectFailed'))
            }
            setData((current) => current !== null && typeof current === 'object' ? { ...current, sessionExpert: null } : current)
            if (option.id === currentId) return
          }
          if (needsNewChat === true) {
            if (props === null || typeof props !== 'object' || typeof props.startWith !== 'function') throw new Error(t('agentPickerSelectFailed'))
            const result = await props.startWith(option.id)
            if (result !== null && typeof result === 'object' && result.ok === false) throw new Error(typeof result.error === 'string' && result.error !== '' ? result.error : t('agentPickerSelectFailed'))
          } else {
            if (props === null || typeof props !== 'object' || typeof props.select !== 'function') throw new Error(t('agentPickerSelectFailed'))
            const result = await props.select(option.id)
            if (result === null || typeof result !== 'object' || result.ok !== true) throw new Error(result !== null && typeof result === 'object' && typeof result.error === 'string' && result.error !== '' ? result.error : t('agentPickerSelectFailed'))
          }
        } catch (failure) {
          setError(failure !== null && typeof failure === 'object' && typeof failure.message === 'string' && failure.message !== '' ? failure.message : t('agentPickerSelectFailed'))
        } finally {
          setBusy(false)
        }
      }

      function menuItem(option) {
        let selected = false
        if (option.kind === 'managed') selected = activeExpertId !== '' && option.id === activeExpertId
        else if (option.kind === 'none') selected = activeExpert === null && (option.id === '' ? currentId === '' : option.id === currentId)
        else if (option.kind === 'preset') selected = activeExpert === null && option.id !== '' && option.id === currentId
        else selected = option.id !== '' && option.id === currentId
        return h('button', {
          key: option.key,
          type: 'button',
          role: 'menuitemradio',
          'aria-checked': selected ? 'true' : 'false',
          'data-selected': selected ? 'true' : 'false',
          'data-agent-value': option.id,
          className: 'qols-agent-menu-item',
          disabled: option.disabled === true,
          title: option.error !== '' ? option.error : (option.hint !== '' ? option.hint : option.label),
          onClick: () => { void choose(option) },
        },
          h('span', { className: 'qols-agent-menu-icon' }, agentMenuGlyph(option.icon, 16)),
          h('span', { className: 'qols-agent-menu-copy' },
            h('span', { className: 'qols-agent-menu-name' }, option.label, option.badge !== '' ? h('span', { className: 'qols-agent-menu-badge' }, option.badge) : null),
            option.hint !== '' ? h('span', { className: 'qols-agent-menu-hint' }, option.hint) : null,
          ),
          h('span', { className: 'qols-agent-menu-check', 'aria-hidden': 'true' }, selected ? agentMenuGlyph('check', 14) : null),
        )
      }

      function onMenuKeyDown(event) {
        const menu = menuRef.current
        if (event.key === 'Escape') {
          event.preventDefault()
          setOpen(false)
          const trigger = triggerRef.current
          if (trigger !== null && typeof trigger === 'object' && typeof trigger.focus === 'function') trigger.focus()
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
        if (menu === null || typeof menu !== 'object' || typeof menu.querySelectorAll !== 'function') return
        event.preventDefault()
        const nodes = Array.from(menu.querySelectorAll('[role="menuitemradio"]:not([disabled])'))
        if (nodes.length === 0) return
        const active = typeof document !== 'undefined' ? document.activeElement : null
        const index = nodes.indexOf(active)
        let next = 0
        if (event.key === 'End') next = nodes.length - 1
        else if (event.key === 'ArrowUp') next = index <= 0 ? nodes.length - 1 : index - 1
        else if (event.key === 'ArrowDown') next = index === -1 || index >= nodes.length - 1 ? 0 : index + 1
        const target = nodes[next]
        if (target !== null && typeof target === 'object' && typeof target.focus === 'function') target.focus()
      }

      function menuContent() {
        const children = []
        if (payload === null) {
          children.push(h('div', { key: 'status', className: 'qols-agent-menu-note', role: 'status' }, error !== '' ? `${t('agentPickerLoadFailed')}: ${error}` : t('agentPickerLoading')))
          return children
        }
        const experts = managedRows()
        const dshPresets = presetRows()
        children.push(menuItem(noneRow()))
        if (experts.length > 0) {
          children.push(h('div', { key: 'experts-title', className: 'qols-agent-menu-title', role: 'presentation' }, t('agentPickerMyExperts')))
          children.push(h('div', { key: 'experts-note', className: 'qols-agent-menu-sublabel' }, t('agentPickerExpertNote')))
          for (const option of experts) children.push(menuItem(option))
        }
        if (dshPresets.length > 0) {
          children.push(h('div', { key: 'presets-title', className: 'qols-agent-menu-title', role: 'presentation' }, t('agentPickerDshPresets')))
          for (const option of dshPresets) children.push(menuItem(option))
        }
        if (defaultDisabled(noneRow()) && experts.length === 0 && dshPresets.length === 0) {
          children.push(h('div', { key: 'empty', className: 'qols-agent-menu-note' }, t('agentPickerEmpty')))
        }
        const note = locked ? t('agentPickerLockedNote') : (activeExpert !== null ? t('agentPickerExpertNote') : (isKnownSession ? t('agentPickerFreshNote') : ''))
        if (note !== '') children.push(h('div', { key: 'note', className: 'qols-agent-menu-note' }, note))
        return children
      }

      function defaultDisabled(row) {
        return row.disabled === true
      }

      const label = activeExpertName !== '' ? activeExpertName : selectionLabel(currentId)
      return h('div', { ref: rootRef, className: 'qols-agent-picker' },
        error !== '' && open !== true ? h('span', { className: 'qols-agent-error', role: 'status', title: error }, error) : null,
        h('button', {
          type: 'button',
          ref: triggerRef,
          className: 'qols-agent-trigger',
          style: { anchorName },
          'aria-haspopup': 'menu',
          'aria-expanded': open ? 'true' : 'false',
          'aria-label': `${t('agentPickerLabel')}: ${label}`,
          title: `${t('agentPickerLabel')}: ${label}`,
          disabled: busy,
          onClick: () => { setError(''); setOpen(open !== true) },
          onKeyDown: (event) => {
            if (event.key !== 'ArrowDown') return
            event.preventDefault()
            setOpen(true)
          },
        },
          h('span', { className: 'qols-agent-trigger-icon' }, agentMenuGlyph('agent', 14)),
          h('span', { className: 'qols-agent-trigger-label' }, label),
          h('span', { className: 'qols-agent-trigger-chevron' }, agentMenuGlyph('chevron', 12)),
        ),
        open === true ? h('div', {
          ref: menuRef,
          className: 'qols-agent-menu',
          role: 'menu',
          'aria-label': t('agentPickerLabel'),
          style: { positionAnchor: anchorName },
          onKeyDown: onMenuKeyDown,
        }, menuContent()) : null,
      )
    }

    /**
     * Live cost of the running turn, registered into the composer dock.
     *
     * A turn tail is published only on `turn/end`, so it cannot show a number
     * while the turn is still working. This chip polls the status route (which
     * knows whether a turn is open) and disappears as soon as the turn closes,
     * leaving the exact per-message line behind.
     */
    function LiveTurnCost(props) {
      const sessionId = props !== null && typeof props === 'object' && typeof props.sessionId === 'string' ? props.sessionId : ''
      const [turn, setTurn] = React.useState(null)

      React.useEffect(() => {
        let cancelled = false
        let timer = null
        const suffix = sessionId === '' ? '' : `?sessionId=${encodeURIComponent(sessionId)}`
        async function tick() {
          let isOpen = false
          try {
            const payload = await getJson(`${USAGE_STATUS}${suffix}`)
            const next = payload !== null && typeof payload === 'object' ? (payload.turn ?? null) : null
            isOpen = next !== null && next.open === true
            if (!cancelled) setTurn(next)
          } catch {
            if (!cancelled) setTurn(null)
          }
          // A closed turn is already covered by the message's own line: back off
          // instead of spending a request every two seconds for nothing.
          if (!cancelled) timer = window.setTimeout(() => { void tick() }, isOpen ? 2000 : 15000)
        }
        void tick()
        return () => {
          cancelled = true
          if (timer !== null) window.clearTimeout(timer)
        }
      }, [sessionId])

      if (turn === null || turn.open !== true || turn.totals === null || typeof turn.totals !== 'object') return null
      if (Number(turn.totals.calls) === 0) return null
      return h('div', {
        className: 'qols-live-cost',
        title: t('usageTurn'),
        'data-qols-live-turn': String(turn.sessionTurn ?? turn.turn ?? ''),
      }, `≈ ${money(turn.totals.cost, 'USD')} · ${Number(turn.totals.calls)} ${t('usageCalls')}`)
    }

    /** Writable usage preferences: the cost-meter card, tokens and balance. */
    function UsageSettings() {
      const [config, setConfig] = React.useState(null)
      const [note, setNote] = React.useState(null)
      const [busy, setBusy] = React.useState(false)

      React.useEffect(() => {
        let cancelled = false
        getJson(USAGE_CONFIG).then((payload) => {
          if (cancelled) return
          setConfig(payload !== null && typeof payload === 'object' && payload.config !== null && typeof payload.config === 'object' ? payload.config : null)
        }).catch(() => {
          if (!cancelled) setConfig(null)
        })
        return () => { cancelled = true }
      }, [])

      async function patch(change) {
        setBusy(true)
        try {
          const payload = await postJson(USAGE_CONFIG, change)
          if (payload !== null && typeof payload === 'object' && payload.config !== null && typeof payload.config === 'object') {
            setConfig(payload.config)
            publishUsageSettings(payload.config)
          }
          setNote({ kind: 'ok', text: t('usageSettingsSaved') })
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('usageSettingsFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      if (config === null) return null
      const switches = [
        { key: 'hideCostMeter', label: t('usageHideCostMeter'), on: config.hideCostMeter === true },
        { key: 'showTokens', label: t('usageShowTokens'), on: config.showTokens === true },
        { key: 'showAmounts', label: t('usageShowAmounts'), on: config.showAmounts !== false },
      ]
      return h('section', { className: 'qols-card' },
        h('div', { className: 'qols-card-head' },
          h('h4', { className: 'qols-feature-title' }, t('usageTitle')),
        ),
        h('p', { className: 'qols-feature-desc' }, t('usageHint')),
        h('div', { className: 'qols-switch-list' }, switches.map((option) => h('div', { key: option.key, className: 'qols-switch-row' },
          h('span', { className: 'qols-switch-label' }, option.label),
          h('button', {
            type: 'button',
            className: 'qols-switch',
            role: 'switch',
            'aria-checked': option.on ? 'true' : 'false',
            'aria-label': option.label,
            disabled: busy,
            onClick: () => { void patch({ [option.key]: option.on !== true }) },
          }, h('span', { className: 'qols-switch-thumb', 'aria-hidden': true })),
        ))),
        note !== null ? h('div', { className: note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error', role: 'status' }, note.text) : null,
      )
    }

    const STUDIO_TABS = [
      { id: 'skills', label: 'studioTabSkills', hint: 'studioTabSkillsHint', desc: 'studioTabSkillsDesc' },
      { id: 'commands', label: 'studioTabCommands', hint: 'studioTabCommandsHint', desc: 'studioTabCommandsDesc' },
      { id: 'rules', label: 'studioTabRules', hint: 'studioTabRulesHint', desc: 'studioTabRulesDesc' },
      { id: 'agents', label: 'studioTabAgents', hint: 'studioTabAgentsHint', desc: 'studioTabAgentsDesc' },
      { id: 'instruction', label: 'studioTabInstruction', hint: 'studioTabInstructionHint', desc: 'studioTabInstructionDesc' },
    ]

    const STUDIO_TAB_GLYPHS = {
      skills: ['path', { d: 'M8 1.8l1.8 3.8 4.2.6-3 3 .7 4.2L8 11.4 4.3 13.4 5 9.2 2 6.2l4.2-.6L8 1.8z' }],
      commands: ['path', { d: 'M3.2 4.6 6.4 8l-3.2 3.4M8.4 11.6h4.4' }],
      rules: ['path', { d: 'M5.5 4.2h7.3M5.5 8h7.3M5.5 11.8h7.3M2.6 4.2h.1M2.6 8h.1M2.6 11.8h.1' }],
      agents: ['path', { d: 'M8 8.1a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM2.9 13.4c.6-2.3 2.6-3.6 5.1-3.6s4.5 1.3 5.1 3.6' }],
      instruction: ['path', { d: 'M4 2.2h4.8L12 5.4v8.4H4V2.2zM8.8 2.2v3.2H12M6 8.2h4M6 10.8h4' }],
      releases: ['path', { d: 'M3.2 2.4h9.6v11.2H3.2zM5.4 5.2h5.2M5.4 7.8h5.2M5.4 10.4h3.2' }],
    }

    /** Small stroke glyph per Studio tab; no external icon dependency. */
    function StudioTabIcon(props) {
      const id = props !== null && typeof props === 'object' && typeof props.id === 'string' ? props.id : 'skills'
      const glyph = STUDIO_TAB_GLYPHS[id] ?? STUDIO_TAB_GLYPHS.skills
      return h('svg', {
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: '1.4',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      }, h(glyph[0], glyph[1]))
    }

    /** Shared empty / no-match block with the tab glyph. */
    function StudioEmpty(props) {
      const icon = props !== null && typeof props === 'object' && typeof props.icon === 'string' ? props.icon : 'skills'
      const text = props !== null && typeof props === 'object' && typeof props.text === 'string' ? props.text : ''
      return h('div', { className: 'qols-studio-empty' },
        h('span', { className: 'qols-studio-empty-icon', 'aria-hidden': 'true' }, h(StudioTabIcon, { id: icon })),
        h('span', { className: 'qols-studio-empty-text' }, text),
      )
    }

    /** Questionnaire the new Session starts with, one per Studio section. */
    function studioChatPrompt(tab) {
      if (tab === 'commands') return t('studioChatPromptCommands')
      if (tab === 'rules') return t('studioChatPromptRules')
      if (tab === 'agents') return t('studioChatPromptAgents')
      return t('studioChatPromptSkills')
    }

    /**
     * Commands tab state: the stored slash commands, the editor draft and the
     * registration state reported by the host. A hook, so the header (count and
     * the New command button) and the body share one source of truth.
     */
    function useCommands(query) {
      const [data, setData] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      const [confirming, setConfirming] = useConfirmKey()

      const load = React.useCallback(async () => {
        try {
          setData(await getJson(STUDIO_COMMANDS_ROUTE))
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      const commands = data !== null && Array.isArray(data.commands) ? data.commands : []
      const visible = searchFilter(commands, query, (command) => {
        const action = command.action !== null && typeof command.action === 'object' ? command.action : {}
        return [command.name, command.description, action.text]
      })

      function startNew() {
        setNote(null)
        setDraft({ editing: false, name: '', description: '', type: 'prompt', text: '' })
      }

      function startEdit(command) {
        setNote(null)
        const action = command.action !== null && typeof command.action === 'object' ? command.action : {}
        setDraft({
          editing: true,
          name: command.name,
          description: command.description,
          type: action.type ?? 'prompt',
          text: action.text ?? '',
        })
      }

      function patch(field, value) {
        setDraft((current) => (current === null ? current : { ...current, [field]: value }))
      }

      async function save() {
        if (draft === null) return
        setBusy(true)
        try {
          const action = { type: draft.type, text: draft.text }
          await postJson(STUDIO_COMMANDS_ROUTE, {
            name: draft.name,
            description: draft.description,
            action,
          })
          setDraft(null)
          setNote({ kind: 'ok', text: t('studioSaved') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      async function remove(command) {
        setBusy(true)
        try {
          const response = await fetch(`${STUDIO_COMMANDS_ROUTE}?name=${encodeURIComponent(command.name)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          })
          const payload = await response.json().catch(() => null)
          if (!response.ok) {
            throw new Error(payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`)
          }
          setNote({ kind: 'ok', text: t('studioDeleted') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      const form = draft === null ? null : h('div', {
        className: 'qols-studio-form',
        'data-editing': draft.editing === true ? 'true' : 'false',
      },
        h('div', { className: 'qols-studio-form-head' },
          h('span', { className: 'qols-studio-form-title' },
            draft.editing === true ? (t('studioEdit') + ' · /' + draft.name) : t('studioCmdNew')),
        ),
        h('div', { className: 'qols-studio-form-grid' },
          h('label', { className: 'qols-studio-field' }, t('studioName'),
            h('input', {
              type: 'text',
              value: draft.name,
              disabled: draft.editing === true || busy,
              placeholder: 'my-command',
              onChange: (event) => patch('name', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioDescription'),
            h('input', {
              type: 'text',
              value: draft.description,
              disabled: busy,
              onChange: (event) => patch('description', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioCmdType'),
            h('select', {
              value: draft.type,
              disabled: busy,
              onChange: (event) => patch('type', event.target.value),
            },
              h('option', { value: 'prompt' }, t('studioCmdPrompt')),
              h('option', { value: 'say' }, t('studioCmdSay')),
            ),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioCmdText'),
            h('textarea', {
              value: draft.text,
              disabled: busy,
              onChange: (event) => patch('text', event.target.value),
            }),
          ),
        ),
        h('div', { className: 'qols-studio-actions qols-studio-form-actions' },
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            disabled: busy,
            onClick: () => setDraft(null),
          }, t('studioCancel')),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-primary': 'true',
            disabled: busy,
            onClick: () => { void save() },
          }, t('studioSave')),
        ),
      )

      const rows = visible.length === 0
        ? h(StudioEmpty, { icon: 'commands', text: commands.length === 0 ? t('studioCmdEmpty') : t('studioNoMatches') })
        : h('div', { className: 'qols-studio-list' }, visible.map((command) => {
          const action = command.action !== null && typeof command.action === 'object' ? command.action : {}
          const summary = String(action.text ?? '')
          const editing = draft !== null && draft.editing === true && draft.name === command.name
          return h('div', {
            key: command.name,
            className: 'qols-studio-row',
            'data-editing': editing === true ? 'true' : 'false',
          },
            h('div', { className: 'qols-studio-main' },
              h('div', { className: 'qols-studio-line' },
                h('span', { className: 'qols-studio-name' }, `/${command.name}`),
                h('span', {
                  className: 'qols-studio-badge',
                  title: command.registered === true ? undefined : String(command.error ?? ''),
                  'data-source': command.registered === true ? 'registered' : 'unregistered',
                }, command.registered === true ? t('studioCmdRegistered') : t('studioCmdUnregistered')),
              ),
              command.description !== '' ? h('span', { className: 'qols-studio-desc', title: summary }, command.description) : null,
            ),
            h(RowActions, {
              busy,
              confirming: confirming === command.name,
              onAsk: () => setConfirming(command.name),
              onCancel: () => setConfirming(''),
              onDelete: () => { setConfirming(''); void remove(command) },
              onEdit: () => startEdit(command),
            }),
            editing ? form : null,
          )
        }))

      return {
        commands,
        visible,
        draft,
        busy,
        note,
        confirming,
        setConfirming,
        startNew,
        startEdit,
        patch,
        save,
        remove,
        form,
        rows,
        cancel: () => setDraft(null),
      }
    }

    /** Commands tab body; the count and the New command button live in the header. */
    function CommandsView(state) {
      const note = state.note
      return h('div', { className: 'qols-studio-commands' },
        h('div', { className: 'qols-studio-hint' }, t('studioCmdHint')),
        h('div', { className: 'qols-studio-hint' }, t('studioCmdArgs')),
        note !== null ? h('div', {
          className: (note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error') + ' qols-studio-note',
        }, note.text) : null,
        state.draft !== null && state.draft.editing !== true ? state.form : null,
        state.rows,
      )
    }

    /**
     * Rules tab state: the rule files, the exact prompt text they produce and
     * the editor draft. The host mounts one dynamic prompt section per enabled
     * rule and re-syncs on every change, so `preview` matches what the next
     * assembly receives; `sections` and `section.mountedBytes` report the live
     * mounted registrations.
     */
    function useRules(query) {
      const [data, setData] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      const [confirming, setConfirming] = useConfirmKey()

      const load = React.useCallback(async () => {
        try {
          setData(await getJson(STUDIO_RULES_ROUTE))
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      const rules = data !== null && Array.isArray(data.rules) ? data.rules : []
      const visible = searchFilter(rules, query, (rule) => [rule.name, rule.description, rule.source, rule.body])
      const preview = data !== null && typeof data.preview === 'string' ? data.preview : ''
      const projectRoot = data !== null && Array.isArray(data.roots)
        ? data.roots.find((root) => root !== null && typeof root === 'object' && root.id === 'project') ?? null
        : null
      const defaultSource = projectRoot !== null && projectRoot.available === true ? 'project' : 'user'

      function startNew() {
        setNote(null)
        setDraft({ editing: false, source: defaultSource, name: '', description: '', enabled: true, body: '' })
      }

      function startEdit(rule) {
        setNote(null)
        setDraft({
          editing: true,
          source: rule.source,
          name: rule.name,
          description: rule.description,
          enabled: rule.enabled !== false,
          body: rule.body,
        })
      }

      function patch(field, value) {
        setDraft((current) => (current === null ? current : { ...current, [field]: value }))
      }

      async function save() {
        if (draft === null) return
        setBusy(true)
        try {
          await postJson(STUDIO_RULES_ROUTE, {
            source: draft.source,
            name: draft.name,
            description: draft.description,
            enabled: draft.enabled,
            body: draft.body,
          })
          setDraft(null)
          setNote({ kind: 'ok', text: t('studioRuleSaved') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      async function remove(rule) {
        setBusy(true)
        try {
          const response = await fetch(`${STUDIO_RULES_ROUTE}?source=${encodeURIComponent(rule.source)}&name=${encodeURIComponent(rule.name)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          })
          const payload = await response.json().catch(() => null)
          if (!response.ok) {
            throw new Error(payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`)
          }
          setNote({ kind: 'ok', text: t('studioRuleDeleted') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      const form = draft === null ? null : h('div', {
        className: 'qols-studio-form',
        'data-editing': draft.editing === true ? 'true' : 'false',
      },
        h('div', { className: 'qols-studio-form-head' },
          h('span', { className: 'qols-studio-form-title' },
            draft.editing === true ? (t('studioEdit') + ' · ' + draft.source + '/' + draft.name) : t('studioRuleNew')),
        ),
        h('div', { className: 'qols-studio-form-grid' },
          h('label', { className: 'qols-studio-field' }, t('studioName'),
            h('input', {
              type: 'text',
              value: draft.name,
              disabled: draft.editing === true || busy,
              placeholder: 'my-rule',
              onChange: (event) => patch('name', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioDescription'),
            h('input', {
              type: 'text',
              value: draft.description,
              disabled: busy,
              onChange: (event) => patch('description', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioSource'),
            h('select', {
              value: draft.source,
              disabled: draft.editing === true || busy,
              onChange: (event) => patch('source', event.target.value),
            },
              h('option', { value: 'project' }, t('studioProject')),
              h('option', { value: 'user' }, t('studioUser')),
            ),
          ),
          h('label', { className: 'qols-studio-enabled' },
            h('input', {
              type: 'checkbox',
              checked: draft.enabled !== false,
              disabled: busy,
              onChange: (event) => patch('enabled', event.target.checked),
            }),
            h('span', null, t('studioRuleEnabled')),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioBody'),
            h('textarea', {
              value: draft.body,
              disabled: busy,
              onChange: (event) => patch('body', event.target.value),
            }),
          ),
        ),
        h('div', { className: 'qols-studio-actions qols-studio-form-actions' },
          h('button', { type: 'button', className: 'qols-studio-button', disabled: busy, onClick: () => setDraft(null) }, t('studioCancel')),
          h('button', { type: 'button', className: 'qols-studio-button', 'data-primary': 'true', disabled: busy, onClick: () => { void save() } }, t('studioSave')),
        ),
      )

      const rows = visible.length === 0
        ? h(StudioEmpty, { icon: 'rules', text: rules.length === 0 ? t('studioRuleEmpty') : t('studioNoMatches') })
        : h('div', { className: 'qols-studio-list' }, visible.map((rule) => {
          const rowKey = `${rule.source}:${rule.name}`
          const editing = draft !== null && draft.editing === true && draft.name === rule.name && draft.source === rule.source
          return h('div', {
            key: rowKey,
            className: 'qols-studio-row',
            'data-editing': editing === true ? 'true' : 'false',
          },
            h('div', { className: 'qols-studio-main' },
              h('div', { className: 'qols-studio-line' },
                h('span', { className: 'qols-studio-name' }, `${rule.source}/${rule.name}`),
                h('span', { className: 'qols-studio-badge', 'data-source': rule.enabled === false ? 'unregistered' : 'registered' },
                  rule.enabled === false ? 'off' : 'on'),
                rule.valid !== true
                  ? h('span', { className: 'qols-studio-badge', 'data-tone': 'error', title: (rule.problems ?? []).join('; ') }, 'invalid')
                  : null,
              ),
              rule.description !== '' ? h('span', { className: 'qols-studio-desc' }, rule.description) : null,
            ),
            h(RowActions, {
              busy,
              confirming: confirming === rowKey,
              onAsk: () => setConfirming(rowKey),
              onCancel: () => setConfirming(''),
              onDelete: () => { setConfirming(''); void remove(rule) },
              onEdit: () => startEdit(rule),
            }),
            editing ? form : null,
          )
        }))

      return {
        rules,
        visible,
        preview,
        draft,
        busy,
        note,
        confirming,
        setConfirming,
        startNew,
        startEdit,
        patch,
        save,
        remove,
        form,
        rows,
        cancel: () => setDraft(null),
      }
    }

    /** Rules tab body: the prompt preview, the editor and the rule list. */
    function RulesView(state) {
      const note = state.note
      return h('div', { className: 'qols-studio-commands' },
        h('div', { className: 'qols-studio-hint' }, t('studioRuleHint')),
        note !== null ? h('div', {
          className: (note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error') + ' qols-studio-note',
        }, note.text) : null,
        state.preview !== ''
          ? h('div', { className: 'qols-studio-preview-block' },
            h('div', { className: 'qols-studio-hint' }, t('studioRulePreview')),
            h('pre', { className: 'qols-studio-preview' }, state.preview),
          )
          : null,
        state.draft !== null && state.draft.editing !== true ? state.form : null,
        state.rows,
      )
    }

    /**
     * Agents tab: the composed preset roster plus studio-managed agents.
     * Managed agents are created/updated via POST (registered live through
     * agentPresets.register) and deleted via DELETE; the form edits persona
     * prose, capabilities and extra plugin packages. The host owns validation.
     */
    function useAgents(query) {
      const [data, setData] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [detail, setDetail] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      const [confirming, setConfirming] = useConfirmKey()

      const load = React.useCallback(async () => {
        try {
          setData(await getJson(STUDIO_AGENTS_ROUTE))
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      const presets = data !== null && Array.isArray(data.presets) ? data.presets : []
      const available = data !== null && data.available === true
      const managed = data !== null && Array.isArray(data.managed) ? data.managed : []
      const templates = data !== null && Array.isArray(data.templates) ? data.templates : []
      const managedIds = new Set(managed.map((agent) => agent.id))
      const customPresets = presets.filter((preset) => !managedIds.has(preset.id))
      const visibleManaged = searchFilter(managed, query, (agent) => [agent.id, agent.name, agent.description, agent.persona])
      const visiblePresets = searchFilter(customPresets, query, (preset) => [preset.id, preset.name, preset.description])
      const visible = visibleManaged.concat(visiblePresets)
      const managedById = new Map(managed.map((agent) => [agent.id, agent]))
      const presetIds = new Set(presets.map((preset) => preset.id))
      const catalog = data !== null && Array.isArray(data.catalog) ? data.catalog : []

      function defaultCaps() {
        const caps = {}
        for (const entry of catalog) caps[entry.key] = entry.default === true
        return caps
      }

      function startNew() {
        setNote(null)
        setDraft({ mode: 'create', id: '', name: '', description: '', order: '', persona: '', caps: defaultCaps(), extra: '' })
      }

      function startTemplate(template) {
        if (template === null || typeof template !== 'object') return
        setNote(null)
        const taken = new Set([...managed.map((agent) => agent.id), ...presets.map((preset) => preset.id)])
        const baseId = typeof template.id === 'string' && template.id !== '' ? template.id : 'expert'
        let id = baseId
        let suffix = 2
        while (taken.has(id)) {
          id = `${baseId}-${suffix}`
          suffix += 1
        }
        const caps = defaultCaps()
        for (const key of Array.isArray(template.caps) ? template.caps : []) caps[key] = true
        setDraft({
          mode: 'create',
          id,
          name: typeof template.name === 'string' ? template.name : '',
          description: typeof template.description === 'string' ? template.description : '',
          order: template.order === null || template.order === undefined ? '' : String(template.order),
          persona: typeof template.persona === 'string' ? template.persona : '',
          caps,
          extra: '',
        })
      }

      function templateLabel(prefix, template, fallback) {
        const camel = String(template.id).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())
        const key = prefix + camel
        const value = t(key)
        return typeof value === 'string' && value !== '' && value !== key ? value : (typeof fallback === 'string' ? fallback : '')
      }

      function startEdit(agent) {
        setNote(null)
        const caps = {}
        for (const entry of catalog) caps[entry.key] = false
        for (const key of Array.isArray(agent.caps) ? agent.caps : []) caps[key] = true
        setDraft({
          mode: 'edit',
          id: agent.id,
          name: typeof agent.name === 'string' ? agent.name : '',
          description: typeof agent.description === 'string' ? agent.description : '',
          order: agent.order === null || agent.order === undefined ? '' : String(agent.order),
          persona: typeof agent.persona === 'string' ? agent.persona : '',
          caps,
          extra: Array.isArray(agent.extra) ? agent.extra.join('\n') : '',
        })
      }

      function patchField(field, value) {
        setDraft((current) => (current === null ? current : { ...current, [field]: value }))
      }

      function toggleCap(key, checked) {
        setDraft((current) => (current === null ? current : { ...current, caps: { ...current.caps, [key]: checked } }))
      }

      async function save() {
        if (draft === null) return
        setBusy(true)
        setNote(null)
        try {
          const payload = await postJson(STUDIO_AGENTS_ROUTE, {
            id: draft.id,
            name: draft.name,
            description: draft.description,
            order: draft.order,
            persona: draft.persona,
            caps: Object.keys(draft.caps).filter((key) => draft.caps[key] === true),
            extra: draft.extra.split('\n').map((line) => line.trim()).filter((line) => line !== ''),
          })
          const registration = payload !== null && payload.registration !== null && typeof payload.registration === 'object' ? payload.registration : null
          if (registration !== null && registration.state === 'failed') {
            setNote({ kind: 'error', text: `${t('studioAgentFailedLoad')}: ${registration.error ?? ''}` })
          } else {
            setNote({ kind: 'ok', text: t(draft.mode === 'edit' ? 'studioAgentUpdated' : 'studioAgentSaved') })
          }
          setDraft(null)
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      async function remove(id) {
        setBusy(true)
        try {
          const response = await fetch(`${STUDIO_AGENTS_ROUTE}?id=${encodeURIComponent(id)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          })
          const payload = await response.json().catch(() => null)
          if (!response.ok) {
            throw new Error(payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`)
          }
          setConfirming('')
          if (detail !== null && detail.id === id) setDetail(null)
          if (draft !== null && draft.mode === 'edit' && draft.id === id) setDraft(null)
          setNote({ kind: 'ok', text: t('studioAgentDeleted') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      async function copyComposition() {
        if (detail === null || detail.content === '') return
        try {
          await navigator.clipboard.writeText(detail.content)
          setNote({ kind: 'ok', text: t('studioAgentCopied') })
        } catch (failure) {
          setNote({ kind: 'error', text: messageOf(failure) })
        }
      }

      async function showPreset(id) {
        if (detail !== null && detail.id === id) {
          setDetail(null)
          return
        }
        setBusy(true)
        setNote(null)
        try {
          const payload = await getJson(`${STUDIO_AGENTS_ROUTE}?preset=${encodeURIComponent(id)}`)
          const preset = payload !== null && payload.preset !== null && typeof payload.preset === 'object' ? payload.preset : null
          setDetail(preset === null ? null : {
            id,
            content: typeof preset.content === 'string' ? preset.content : '',
            truncated: preset.truncated === true,
          })
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      const form = draft === null ? null : h('div', {
        className: 'qols-studio-form',
        'data-editing': draft.mode === 'edit' ? 'true' : 'false',
      },
        h('div', { className: 'qols-studio-form-head' },
          h('span', { className: 'qols-studio-form-title' },
            draft.mode === 'edit' ? (t('studioEdit') + ' · ' + draft.id) : (draft.id !== '' ? (t('studioAgentNew') + ' · ' + draft.id) : t('studioAgentNew'))),
        ),
        h('div', { className: 'qols-studio-form-grid' },
          h('label', { className: 'qols-studio-field' }, t('studioAgentId'),
            h('input', {
              type: 'text',
              value: draft.id,
              disabled: busy || draft.mode === 'edit',
              placeholder: 'my-expert',
              onChange: (event) => patchField('id', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioName'),
            h('input', {
              type: 'text',
              value: draft.name,
              disabled: busy,
              onChange: (event) => patchField('name', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioDescription'),
            h('input', {
              type: 'text',
              value: draft.description,
              disabled: busy,
              onChange: (event) => patchField('description', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioAgentOrder'),
            h('input', {
              type: 'text',
              inputMode: 'numeric',
              value: draft.order,
              disabled: busy,
              placeholder: '5',
              onChange: (event) => patchField('order', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioAgentPersona'),
            h('textarea', {
              className: 'qols-studio-textarea-persona',
              value: draft.persona,
              disabled: busy,
              placeholder: 'You are a meticulous code reviewer…',
              onChange: (event) => patchField('persona', event.target.value),
            }),
          ),
          h('div', { className: 'qols-studio-hint qols-studio-field-wide' }, t('studioAgentPersonaHint')),
          h('div', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioAgentCaps'),
            h('div', { className: 'qols-studio-checks' },
              catalog.map((entry) => h('label', { key: entry.key, className: 'qols-studio-enabled' },
                h('input', {
                  type: 'checkbox',
                  checked: draft.caps[entry.key] === true,
                  disabled: busy,
                  onChange: (event) => toggleCap(entry.key, event.target.checked),
                }),
                t(`studioAgentCap_${entry.key}`),
              )),
            ),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioAgentExtra'),
            h('textarea', {
              className: 'qols-studio-textarea-compact',
              value: draft.extra,
              disabled: busy,
              placeholder: '@deepseek-ai/dsh-tool-jobs\n@deepseek-ai/dsh-present',
              onChange: (event) => patchField('extra', event.target.value),
            }),
          ),
        ),
        h('div', { className: 'qols-studio-actions qols-studio-form-actions' },
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            disabled: busy,
            onClick: () => { setDraft(null); setNote(null) },
          }, t('studioCancel')),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-primary': 'true',
            disabled: busy,
            onClick: () => { void save() },
          }, t(draft.mode === 'edit' ? 'studioAgentSaveEdit' : 'studioAgentSave')),
        ),
      )

      return {
        presets: visiblePresets,
        managed: visibleManaged,
        templates,
        presetIds,
        templateLabel,
        visible,
        query,
        total: managed.length + customPresets.length,
        dshTotal: presets.length,
        available,
        managedById,
        draft,
        detail,
        busy,
        note,
        confirming,
        setConfirming,
        startNew,
        startTemplate,
        startEdit,
        save,
        remove,
        copyComposition,
        showPreset,
        form,
        cancel: () => { setDraft(null) },
      }
    }

    /** Agents tab body: live expert creation, the composed roster, compositions. */
    function AgentsView(state) {
      const searchText = typeof state.query === 'string' ? state.query.trim() : ''
      const searching = searchText !== ''

      function detailBlock(id) {
        if (state.detail === null || state.detail.id !== id || state.detail.content === '') return null
        return h('div', { className: 'qols-studio-detail' },
          h('pre', { className: 'qols-studio-preview' }, state.detail.content),
          h('div', { className: 'qols-studio-actions' },
            h('button', {
              type: 'button',
              className: 'qols-studio-button',
              onClick: () => { void state.copyComposition() },
            }, t('studioAgentCopyComposition')),
          ),
        )
      }

      function compositionButton(id) {
        return h('button', {
          type: 'button',
          className: 'qols-studio-button',
          disabled: state.busy,
          onClick: () => { void state.showPreset(id) },
        }, state.detail !== null && state.detail.id === id ? t('studioAgentHide') : t('studioAgentShow'))
      }

      function sectionHead(title, hint, count) {
        return h('div', { className: 'qols-studio-section-head' },
          h('span', { className: 'qols-studio-section-title' }, title),
          typeof count === 'string' && count !== ''
            ? h('span', { className: 'qols-studio-count' }, count)
            : null,
          h('span', { className: 'qols-studio-section-hint' }, hint),
        )
      }

      const managedRows = state.managed.map((agent) => {
        const registration = agent.registration !== null && typeof agent.registration === 'object' ? agent.registration : {}
        const registrationState = registration.state === 'registered'
          ? 'registered'
          : (registration.state === 'failed' ? 'failed' : 'unregistered')
        const editing = state.draft !== null && state.draft.mode === 'edit' && state.draft.id === agent.id
        const title = typeof agent.name === 'string' && agent.name !== '' ? agent.name : agent.id
        const summary = typeof agent.description === 'string' && agent.description !== ''
          ? agent.description
          : (typeof agent.persona === 'string' ? agent.persona : '')
        const failure = registrationState === 'failed' && typeof registration.error === 'string' && registration.error !== ''
          ? registration.error
          : ''
        return h('div', { key: agent.id, className: 'qols-studio-item' },
          h('div', { className: 'qols-studio-row', 'data-editing': editing ? 'true' : 'false' },
            h('div', { className: 'qols-studio-main' },
              h('div', { className: 'qols-studio-line' },
                h('span', { className: 'qols-studio-name' }, title),
                title !== agent.id ? h('span', { className: 'qols-studio-id' }, agent.id) : null,
                h('span', {
                  className: 'qols-studio-badge',
                  'data-source': registrationState === 'registered' ? 'registered' : 'unregistered',
                  title: failure !== '' ? failure : undefined,
                }, t(registrationState === 'registered'
                  ? 'studioAgentStatusReady'
                  : (registrationState === 'failed' ? 'studioAgentStatusFailed' : 'studioAgentStatusUnregistered'))),
              ),
              summary !== '' ? h('span', { className: 'qols-studio-desc' }, summary) : null,
              failure !== '' ? h('span', { className: 'qols-studio-hint qols-studio-error-text' }, t('studioAgentLoadError') + ': ' + failure) : null,
            ),
            h('span', { className: 'qols-studio-actions' },
              state.presetIds.has(agent.id) ? compositionButton(agent.id) : null,
              h(RowActions, {
                busy: state.busy,
                confirming: state.confirming === agent.id,
                onAsk: () => state.setConfirming(agent.id),
                onCancel: () => state.setConfirming(''),
                onDelete: () => { void state.remove(agent.id) },
                onEdit: () => state.startEdit(agent),
              }),
            ),
            editing ? state.form : null,
          ),
          detailBlock(agent.id),
        )
      })

      const presetRows = state.presets.map((preset) => h('div', { key: preset.id, className: 'qols-studio-item' },
        h('div', { className: 'qols-studio-row' },
          h('div', { className: 'qols-studio-main' },
            h('div', { className: 'qols-studio-line' },
              h('span', { className: 'qols-studio-name' }, preset.id),
              preset.isDefault === true
                ? h('span', { className: 'qols-studio-badge', 'data-source': 'registered' }, t('studioAgentDefaultBadge'))
                : null,
              preset.broken !== null && preset.broken !== undefined
                ? h('span', { className: 'qols-studio-badge', 'data-source': 'unregistered', title: preset.broken }, t('studioAgentBroken'))
                : null,
            ),
            h('span', { className: 'qols-studio-desc' }, preset.description ?? preset.name ?? ''),
          ),
          h('span', { className: 'qols-studio-actions' }, compositionButton(preset.id)),
        ),
        detailBlock(preset.id),
      ))

      const templateCards = state.draft === null && !searching && state.templates.length > 0
        ? h('div', { className: 'qols-studio-section' },
          sectionHead(t('studioAgentTemplatesTitle'), t('studioAgentTemplatesHint'), ''),
          h('div', { className: 'qols-studio-templates' }, state.templates.map((template) => h('button', {
            key: template.id,
            type: 'button',
            className: 'qols-studio-template',
            disabled: state.busy,
            onClick: () => state.startTemplate(template),
          },
            h('span', { className: 'qols-studio-template-name' }, state.templateLabel('studioAgentTemplate_', template, template.name)),
            h('span', { className: 'qols-studio-template-desc' }, state.templateLabel('studioAgentTemplateDesc_', template, template.description)),
            h('span', { className: 'qols-studio-template-meta' },
              t('studioAgentTemplateUse') + ' · ' + (Array.isArray(template.caps) ? template.caps.length : 0) + ' ' + t('studioAgentCapsShort')),
          ))),
        )
        : null

      const managedSection = (state.draft === null || state.draft.mode !== 'edit') && (!searching || state.managed.length > 0)
        ? h('div', { className: 'qols-studio-section' },
          sectionHead(
            t('studioAgentMyTitle'),
            t('studioAgentMyHint'),
            state.managed.length + ' ' + t(state.managed.length === 1 ? 'studioAgentCountOne' : 'studioAgentCount'),
          ),
          state.managed.length === 0
            ? (searching
              ? null
              : h(StudioEmpty, { icon: 'agents', text: t('studioAgentNoExperts') }))
            : h('div', { className: 'qols-studio-list' }, managedRows),
        )
        : null

      const presetsSection = !searching || state.presets.length > 0
        ? h('div', { className: 'qols-studio-section' },
          sectionHead(t('studioAgentPresetsTitle'), t('studioAgentPresetsHint'), ''),
          state.presets.length === 0
            ? h(StudioEmpty, { icon: 'agents', text: t('studioAgentEmpty') })
            : h('div', { className: 'qols-studio-list' }, presetRows),
        )
        : null

      const noMatches = searching && state.visible.length === 0
        ? h(StudioEmpty, { icon: 'agents', text: t('studioNoMatches') })
        : null

      return h('div', { className: 'qols-studio-commands' },
        h('div', { className: 'qols-studio-hint' }, t('studioAgentHint')),
        h('div', { className: 'qols-studio-expert-tip' },
          h('div', { className: 'qols-studio-expert-tip-title' }, t('studioAgentPickerTitle')),
          h('div', { className: 'qols-studio-hint' }, t('studioAgentPickerHint')),
        ),
        state.available !== true ? h('div', { className: 'qols-studio-roots' }, t('studioAgentUnavailable')) : null,
        state.note !== null ? h('div', {
          className: (state.note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error') + ' qols-studio-note',
        }, state.note.text) : null,
        state.draft !== null && state.draft.mode === 'create' ? state.form : null,
        noMatches,
        state.available === true && noMatches === null ? templateCards : null,
        state.available === true && noMatches === null ? managedSection : null,
        state.available === true && noMatches === null ? presetsSection : null,
        h('div', { className: 'qols-studio-hint' }, t('studioAgentLiveHint')),
      )
    }

    /** UTF-8 size of a string, without trusting the browser's TextEncoder quirks. */
    function utf8Bytes(value) {
      try {
        return new Blob([value]).size
      } catch {
        return value.length
      }
    }

    /**
     * Draft of the instruction editor while the component is unmounted: choosing
     * another tab must not throw away text the user has not saved yet. It is
     * cleared by a successful save and by an explicit reload.
     */
    let instructionDraft = null

    /**
     * The global `AGENTS.md` at the DSH home, edited in place.
     *
     * The host returns the exact bytes on disk, so the editor keeps two things
     * apart: what the file holds and what the textarea holds. Save is enabled
     * only when they differ, which makes "did I save?" answerable at a glance.
     */
    function InstructionView() {
      const [state, setState] = React.useState(null)
      const [text, setText] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)

      const adopt = React.useCallback((payload) => {
        const disk = typeof payload.text === 'string' ? payload.text : ''
        setState(payload)
        if (instructionDraft !== null && instructionDraft !== disk) {
          setText(instructionDraft)
        } else {
          instructionDraft = null
          setText(disk)
        }
      }, [])

      const load = React.useCallback(async () => {
        setBusy(true)
        setNote(null)
        instructionDraft = null
        try {
          const payload = await getJson(STUDIO_INSTRUCTION_ROUTE)
          setState(payload)
          setText(typeof payload.text === 'string' ? payload.text : '')
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('instructionFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }, [])

      React.useEffect(() => {
        let live = true
        setBusy(true)
        void (async () => {
          try {
            const payload = await getJson(STUDIO_INSTRUCTION_ROUTE)
            if (live) adopt(payload)
          } catch (failure) {
            if (live) setNote({ kind: 'error', text: `${t('instructionFailed')}: ${messageOf(failure)}` })
          } finally {
            if (live) setBusy(false)
          }
        })()
        return () => { live = false }
      }, [adopt])

      const disk = state === null || typeof state.text !== 'string' ? '' : state.text
      const dirty = state !== null && text !== disk
      const max = state !== null && Number.isFinite(state.max) ? state.max : 256 * 1024
      const bytes = utf8Bytes(text)
      const lines = text === '' ? 0 : text.split('\n').length

      function edit(value) {
        setText(value)
        instructionDraft = value === disk ? null : value
      }

      async function save() {
        setBusy(true)
        setNote(null)
        try {
          const payload = await postJson(STUDIO_INSTRUCTION_ROUTE, { text })
          instructionDraft = null
          adopt(payload)
          setNote({ kind: 'ok', text: t('instructionSaved') })
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioSaveFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'qols-instruction' },
        h('div', { className: 'qols-studio-roots' }, state === null ? '' : state.path),
        state !== null && state.exists !== true
          ? h('div', { className: 'qols-studio-hint' }, t('instructionMissing'))
          : null,
        h('textarea', {
          value: text,
          rows: 18,
          spellCheck: false,
          'aria-label': t('studioTabInstruction'),
          placeholder: '# AGENTS.md',
          onChange: (event) => edit(event.target.value),
        }),
        h('div', { className: 'qols-instruction-foot' },
          h('span', { className: 'qols-studio-hint' },
            `${lines} · ${bytes} / ${max} ${t('instructionLimit')}${dirty ? ` · ${t('instructionDirty')}` : ''}`),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            disabled: busy,
            onClick: () => { void load() },
          }, t('instructionReload')),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-primary': 'true',
            disabled: busy || !dirty,
            onClick: () => { void save() },
          }, t('instructionSave')),
        ),
        note !== null ? h('div', {
          className: (note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error') + ' qols-studio-note',
          role: 'status',
        }, note.text) : null,
        h('p', { className: 'qols-studio-hint' }, t('instructionHint')),
      )
    }

    /**
     * Studio: the skills editor and the commands tab. The host lists both roots
     * and their skills; saving posts the definition back and the next session
     * loads the file. Commands are registered into the harness right away.
     * Rules are mounted as live per-rule prompt sections, presets are patch entries.
     */
    function StudioPanel(props) {
      const inDialog = props !== null && typeof props === 'object' && props.inDialog === true
      const onClose = props !== null && typeof props === 'object' && typeof props.onClose === 'function' ? props.onClose : null
      const [data, setData] = React.useState(null)
      const [tab, setTab] = React.useState('skills')
      const [draft, setDraft] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      const [query, setQuery] = React.useState('')
      const [confirming, setConfirming] = useConfirmKey()
      const commands = useCommands(query)
      const rules = useRules(query)
      const agents = useAgents(query)

      const load = React.useCallback(async () => {
        try {
          setData(await getJson(STUDIO_ROUTE))
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      const roots = data !== null && Array.isArray(data.roots) ? data.roots : []
      const skills = data !== null && Array.isArray(data.skills) ? data.skills : []
      const visibleSkills = searchFilter(skills, query, (skill) => [skill.name, skill.description, skill.whenToUse, skill.source])
      const project = roots.find((root) => root !== null && typeof root === 'object' && root.id === 'project') ?? null
      const defaultSource = project !== null && project.available === true ? 'project' : 'user'

      function startNew() {
        setNote(null)
        setTab('skills')
        setDraft({
          editing: false,
          source: defaultSource,
          name: '',
          description: '',
          whenToUse: '',
          body: '',
          disableModelInvocation: false,
          userInvocable: true,
          metadataLines: [],
          unknown: [],
        })
      }

      function startEdit(skill) {
        setNote(null)
        setDraft({
          editing: true,
          source: skill.source,
          name: skill.name,
          description: skill.description,
          whenToUse: skill.whenToUse,
          body: skill.body,
          disableModelInvocation: skill.disableModelInvocation === true,
          userInvocable: skill.userInvocable !== false,
          metadataLines: skill.metadataLines,
          unknown: skill.unknown,
        })
      }

      function patch(field, value) {
        setDraft((current) => (current === null ? current : { ...current, [field]: value }))
      }

      async function save() {
        if (draft === null) return
        setBusy(true)
        try {
          await postJson(STUDIO_ROUTE, draft)
          setDraft(null)
          setNote({ kind: 'ok', text: t('studioSaved') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      async function remove(skill) {
        setBusy(true)
        try {
          const suffix = `?source=${encodeURIComponent(skill.source)}&name=${encodeURIComponent(skill.name)}`
          const response = await fetch(`${STUDIO_ROUTE}${suffix}`, {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
          })
          const payload = await response.json().catch(() => null)
          if (!response.ok) {
            throw new Error(payload !== null && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`)
          }
          setNote({ kind: 'ok', text: t('studioDeleted') })
          await load()
        } catch (failure) {
          setNote({ kind: 'error', text: `${t('studioFailed')}: ${messageOf(failure)}` })
        } finally {
          setBusy(false)
        }
      }

      const form = draft === null ? null : h('div', { className: 'qols-studio-form', 'data-editing': draft.editing === true ? 'true' : 'false' },
        h('div', { className: 'qols-studio-form-head' },
        h('span', { className: 'qols-studio-form-title' }, draft.editing === true ? (t('studioEdit') + ' · ' + draft.name) : t('studioNew')),
          draft.source === 'project' || draft.source === 'user'
            ? h('span', { className: 'qols-studio-badge', 'data-source': draft.source }, t(draft.source === 'project' ? 'studioProject' : 'studioUser'))
            : null,
        ),
        h('div', { className: 'qols-studio-form-grid' },
          h('label', { className: 'qols-studio-field' }, t('studioName'),
            h('input', {
              type: 'text',
              value: draft.name,
              disabled: draft.editing === true || busy,
              placeholder: 'my-skill',
              onChange: (event) => patch('name', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioDescription'),
            h('input', {
              type: 'text',
              value: draft.description,
              disabled: busy,
              onChange: (event) => patch('description', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field qols-studio-field-wide' }, t('studioWhenToUse'),
            h('input', {
              type: 'text',
              value: draft.whenToUse,
              disabled: busy,
              onChange: (event) => patch('whenToUse', event.target.value),
            }),
          ),
          h('label', { className: 'qols-studio-field' }, t('studioSource'),
            h('select', {
              value: draft.source,
              disabled: draft.editing === true || busy,
              onChange: (event) => patch('source', event.target.value),
            },
              h('option', { value: 'project', disabled: project === null || project.available !== true }, t('studioProject')),
              h('option', { value: 'user' }, t('studioUser')),
            ),
          ),
        ),
        h('div', { className: 'qols-studio-checks' },
          h('label', { className: 'qols-studio-enabled' },
            h('input', {
              type: 'checkbox',
              checked: draft.disableModelInvocation !== true,
              disabled: busy,
              onChange: (event) => patch('disableModelInvocation', event.target.checked !== true),
            }),
            h('span', null, t('studioModelInvocation')),
          ),
          h('label', { className: 'qols-studio-enabled' },
            h('input', {
              type: 'checkbox',
              checked: draft.userInvocable !== false,
              disabled: busy,
              onChange: (event) => patch('userInvocable', event.target.checked !== false),
            }),
            h('span', null, t('studioUserInvocable')),
          ),
        ),
        h('label', { className: 'qols-studio-field' }, t('studioBody'),
          h('textarea', {
            value: draft.body,
            disabled: busy,
            onChange: (event) => patch('body', event.target.value),
          }),
        ),
        h('div', { className: 'qols-studio-actions qols-studio-form-actions' },
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            disabled: busy,
            onClick: () => setDraft(null),
          }, t('studioCancel')),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-primary': 'true',
            disabled: busy,
            onClick: () => { void save() },
          }, t('studioSave')),
        ),
      )

    function emptyState(text) {
      return h(StudioEmpty, { icon: tab, text })
    }

      const rows = tab !== 'skills'
        ? emptyState(t('studioSoon'))
        : skills.length === 0
          ? emptyState(t('studioEmpty'))
          : visibleSkills.length === 0
            ? emptyState(t('studioNoMatches'))
            : h('div', { className: 'qols-studio-list' }, visibleSkills.map((skill) => {
              const rowKey = `${skill.source}:${skill.name}`
              const editing = draft !== null && draft.editing === true && draft.source === skill.source && draft.name === skill.name
              return h('div', { key: rowKey, className: 'qols-studio-row', 'data-editing': editing ? 'true' : 'false' },
                h('div', { className: 'qols-studio-main' },
                  h('div', { className: 'qols-studio-line' },
                    h('span', { className: 'qols-studio-name' }, skill.name),
                    h('span', { className: 'qols-studio-badge', 'data-source': skill.source }, skill.source),
                    skill.writable === false ? h('span', { className: 'qols-studio-badge' }, t('studioReadOnly')) : null,
                    skill.valid !== true
                      ? h('span', { className: 'qols-studio-badge', 'data-tone': 'error', title: (skill.problems ?? []).join('; ') }, 'invalid')
                      : null,
                  ),
                  skill.description !== '' ? h('span', { className: 'qols-studio-desc', title: skill.path }, skill.description) : null,
                ),
                skill.writable === false
                  ? null
                  : h(RowActions, {
                    busy,
                    confirming: confirming === rowKey,
                    onAsk: () => setConfirming(rowKey),
                    onCancel: () => setConfirming(''),
                    onDelete: () => { setConfirming(''); void remove(skill) },
                    onEdit: () => startEdit(skill),
                  }),
                editing ? form : null,
              )
            }))

      const body = tab === 'commands'
        ? h(CommandsView, commands)
        : tab === 'skills'
          ? data === null && draft === null
            ? h('div', { className: 'qols-studio-skeleton', role: 'status', 'aria-label': t('studioLoading') },
              h('span', null), h('span', null), h('span', null))
            : h(React.Fragment, null,
              roots.length === 0 ? null : h('div', { className: 'qols-studio-roots' },
                roots.map((root) => `${root.id}: ${root.dir ?? 'unavailable'}${root.writable === false ? ` (${t('studioReadOnly')})` : ''}`).join('  ·  '),
              ),
              project === null || project.available !== true
                ? h('div', { className: 'qols-studio-roots' }, t('studioProjectUnavailable'))
                : null,
              note !== null ? h('div', { className: note.kind === 'ok' ? 'qols-dialog-ok qols-studio-note' : 'qols-dialog-error qols-studio-note', role: 'status' }, note.text) : null,
              draft !== null && draft.editing !== true ? h('div', { className: 'qols-studio-new-form' }, form) : null,
              rows,
            )
          : tab === 'rules'
            ? h(RulesView, rules)
            : tab === 'agents'
              ? h(AgentsView, agents)
        : tab === 'instruction'
          ? h(InstructionView, null)
          : h(StudioEmpty, { icon: tab, text: t('studioSoon') })

      const tabBusy = tab === 'skills' ? busy : tab === 'commands' ? commands.busy : tab === 'rules' ? rules.busy : tab === 'agents' ? agents.busy : false
      const tabDraft = tab === 'skills' ? draft !== null : tab === 'commands' ? commands.draft !== null : tab === 'rules' ? rules.draft !== null : tab === 'agents' ? agents.draft !== null : false
      const newButton = tab === 'skills'
        ? h('button', {
          type: 'button',
          className: 'qols-studio-button',
          'data-primary': 'true',
          disabled: busy || draft !== null,
          onClick: startNew,
        }, t('studioNew'))
        : tab === 'commands'
          ? h('button', {
            type: 'button',
            className: 'qols-studio-button',
            'data-primary': 'true',
            disabled: commands.busy || commands.draft !== null,
            onClick: commands.startNew,
          }, t('studioCmdNew'))
          : tab === 'rules'
            ? h('button', {
              type: 'button',
              className: 'qols-studio-button',
              'data-primary': 'true',
              disabled: rules.busy || rules.draft !== null,
              onClick: rules.startNew,
            }, t('studioRuleNew'))
            : tab === 'agents'
              ? h('button', {
                type: 'button',
                className: 'qols-studio-button',
                'data-primary': 'true',
                disabled: agents.busy || agents.draft !== null || agents.available !== true,
                onClick: agents.startNew,
              }, t('studioAgentNew'))
              : null

      function startChat() {
        if (studioChat === null) return
        const opened = studioChat(studioChatPrompt(tab))
        if (opened === true && onClose !== null) onClose()
      }

      const activeTab = STUDIO_TABS.find((entry) => entry.id === tab) ?? STUDIO_TABS[0]
      function switchTab(next, focus) {
        setTab(next)
        setQuery('')
        setNote(null)
        if (focus === true && typeof document !== 'undefined') {
          const button = document.querySelector(`.qols-studio-tab[data-tab="${next}"]`)
          if (button !== null && typeof button.focus === 'function') button.focus()
        }
      }
      function onTabKeyDown(event) {
        const key = event.key
        if (key !== 'ArrowDown' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return
        const index = STUDIO_TABS.findIndex((entry) => entry.id === tab)
        const from = index < 0 ? 0 : index
        const next = key === 'Home'
          ? 0
          : key === 'End'
            ? STUDIO_TABS.length - 1
            : key === 'ArrowDown' || key === 'ArrowRight'
              ? (from + 1) % STUDIO_TABS.length
              : (from - 1 + STUDIO_TABS.length) % STUDIO_TABS.length
        if (typeof event.preventDefault === 'function') event.preventDefault()
        switchTab(STUDIO_TABS[next].id, true)
      }
      const countNode = tab === 'skills'
        ? h('span', { className: 'qols-studio-count' }, `${visibleSkills.length} ${t(visibleSkills.length === 1 ? 'studioCountOne' : 'studioCount')}`)
        : tab === 'commands'
          ? h('span', { className: 'qols-studio-count' }, `${commands.visible.length} ${t(commands.visible.length === 1 ? 'studioCmdCountOne' : 'studioCmdCount')}`)
          : tab === 'rules'
            ? h('span', { className: 'qols-studio-count' }, `${rules.visible.length} ${t(rules.visible.length === 1 ? 'studioRuleCountOne' : 'studioRuleCount')}`)
            : tab === 'agents'
              ? h('span', { className: 'qols-studio-count' }, `${agents.visible.length} ${t(agents.visible.length === 1 ? 'studioAgentCountOne' : 'studioAgentCount')}`)
              : null
      const toolbar = tab === 'instruction' ? null : h('div', { className: 'qols-studio-head-actions qols-studio-toolbar' },
        h('label', { className: 'qols-studio-search' },
          h('svg', { viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
            h('circle', { cx: '7', cy: '7', r: '4.5', stroke: 'currentColor', strokeWidth: '1.4' }),
            h('path', { d: 'M10.5 10.5 14 14', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }),
          ),
          h('input', {
            type: 'search',
            value: query,
            placeholder: t('studioSearch'),
            'aria-label': t('studioSearch'),
            onChange: (event) => setQuery(event.target.value),
          }),
        ),
        h('button', {
          type: 'button',
          className: 'qols-studio-button qols-studio-chat',
          disabled: tabBusy || tabDraft || studioChat === null,
          title: studioChat === null ? t('studioChatFailed') : t('studioChat'),
          onClick: startChat,
        }, t('studioChat')),
        newButton,
      )

      return h('section', { className: 'qols-studio', 'data-embedded': inDialog ? 'true' : 'false' },
        h('div', { className: 'qols-studio-shell' },
          h('nav', { className: 'qols-studio-nav' },
            h('div', { className: 'qols-studio-tabs', role: 'tablist', 'aria-label': t('studioTitle'), onKeyDown: onTabKeyDown }, STUDIO_TABS.map((entry) => h('button', {
              key: entry.id,
              type: 'button',
              role: 'tab',
              id: `qols-studio-tab-${entry.id}`,
              'aria-controls': 'qols-studio-panel',
              className: 'qols-studio-tab',
              'data-tab': entry.id,
              'aria-selected': tab === entry.id ? 'true' : 'false',
              tabIndex: tab === entry.id ? 0 : -1,
              onClick: () => switchTab(entry.id),
            },
              h('span', { className: 'qols-studio-tab-icon', 'aria-hidden': true }, h(StudioTabIcon, { id: entry.id })),
              h('span', { className: 'qols-studio-tab-copy' },
                h('span', { className: 'qols-studio-tab-label' }, t(entry.label)),
                h('span', { className: 'qols-studio-tab-hint' }, t(entry.hint)),
              ),
            ))),
          ),
          h('div', {
            className: 'qols-studio-pane',
            id: 'qols-studio-panel',
            role: 'tabpanel',
            'aria-labelledby': `qols-studio-tab-${tab}`,
          },
            h('div', { className: 'qols-studio-head' },
              h('div', { className: 'qols-studio-heading' },
                h('div', { className: 'qols-studio-title-row' },
                  inDialog
                    ? h('h3', { className: 'qols-studio-pane-title' }, t(activeTab.label))
                    : h('h4', { className: 'qols-feature-title' }, t('studioTitle')),
                  countNode,
                ),
                h('p', { className: 'qols-studio-pane-desc' }, t(activeTab.desc)),
              ),
              toolbar,
            ),
            h('div', { className: 'qols-studio-body' }, body),
          ),
        ),
      )
    }

    /** Live registration report; the host owns the data, the client only paints it. */
    function DiagnosticsPanel() {
      const [report, setReport] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [copied, setCopied] = React.useState(false)

      const load = React.useCallback(async () => {
        setBusy(true)
        setError('')
        setCopied(false)
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        const timer = controller !== null ? window.setTimeout(() => controller.abort(), 3000) : 0
        try {
          const response = await fetch(DIAG_ROUTE, {
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
            signal: controller !== null ? controller.signal : undefined,
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          setReport(await response.json())
        } catch (failure) {
          setReport(null)
          setError(messageOf(failure))
        } finally {
          if (timer !== 0) window.clearTimeout(timer)
          setBusy(false)
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      async function copy() {
        try {
          await navigator.clipboard.writeText(JSON.stringify(report, null, 2))
          setCopied(true)
          window.setTimeout(() => setCopied(false), 2000)
        } catch (failure) {
          setError(messageOf(failure))
        }
      }

      const rows = report !== null && Array.isArray(report.features) ? report.features : []
      return h('section', { className: 'qols-diag' },
        h('div', { className: 'qols-diag-head' },
          h('h4', { className: 'qols-feature-title' }, t('diagTitle')),
          h('button', {
            type: 'button',
            className: 'qols-diag-button',
            onClick: () => { void load() },
            disabled: busy,
          }, t('diagCheck')),
          h('button', {
            type: 'button',
            className: 'qols-diag-button',
            onClick: () => { void copy() },
            disabled: report === null,
          }, copied ? t('diagCopied') : t('diagCopy')),
        ),
        h('p', { className: 'qols-feature-desc' }, t('diagHint')),
        error !== '' ? h('div', { className: 'qols-diag-error', role: 'alert' }, `${t('diagFailed')}: ${error}`) : null,
        rows.length > 0 ? h('div', { className: 'qols-diag-list' }, rows.map((row) => {
          const detail = typeof row.error === 'string' && row.error !== '' ? row.error : String(row.detail ?? '')
          return h('div', { key: String(row.id ?? ''), className: 'qols-diag-row' },
            h('span', { className: 'qols-diag-name' }, String(row.id ?? '')),
            h('span', { className: 'qols-diag-state', 'data-state': String(row.state ?? '') }, diagLabel(row.state)),
            h('span', { className: 'qols-diag-detail', title: detail }, detail),
          )
        })) : null,
      )
    }

    /** The Prompt Studio glyph, used by the sidebar button and the dialog header. */
    function StudioGlyph(props) {
      const size = props !== null && typeof props === 'object' && Number.isFinite(props.size) ? props.size : 18
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 18 18',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
        strokeLinecap: 'round',
        'aria-hidden': true,
      }, h('path', { d: 'M3 3.5h12v11H3zM5.4 6.4h7.2M5.4 9h7.2M5.4 11.6h4.4' }))
    }

    /**
     * Prompt Studio's open state, owned here instead of by the layout.
     *
     * The studio used to be a main panel: opening it replaced the conversation and
     * closing it had to guess which panel to restore, which felt like the shell
     * breaking. It now behaves like Settings — a frame-wide overlay while the
     * conversation stays mounted behind it, and closing is just closing.
     */
    let studioOpen = false
    const studioOpenListeners = new Set()

    function setStudioOpen(next) {
      const value = next === true
      if (studioOpen === value) return
      studioOpen = value
      for (const listener of studioOpenListeners) {
        try { listener() } catch (error) { console.error('[qols] studio listener failed', error) }
      }
    }

    function useStudioOpen() {
      const [open, setOpen] = React.useState(studioOpen)
      React.useEffect(() => {
        const listener = () => setOpen(studioOpen)
        studioOpenListeners.add(listener)
        setOpen(studioOpen)
        return () => { studioOpenListeners.delete(listener) }
      }, [])
      return open
    }

    /**
     * `shell.overlay` entry: the studio dialog itself, painted above every column
     * and outside their scroll containers. The layer is click-through, so the
     * dialog opts back into pointer events by being a positioned child.
     */
    function StudioOverlay() {
      const open = useStudioOpen()
      return h(StudioDialog, { open, onClose: () => setStudioOpen(false) })
    }

    /**
     * A `sidebar.panellist` row is a panel switch: its own button always calls
     * `layout.selectPanel(id)`. Our two rows are buttons, not panels — they open
     * a floating layer — so the native click is stopped at the row button,
     * before React's delegated handler at the root runs, and our action runs
     * instead. No `main` panel is registered on purpose: if the interception is
     * ever missed, `selectPanel` only logs "not registered" and the centre
     * column keeps the conversation instead of swapping it out.
     */
    function usePanelRowAction(action, expanded, mode) {
      const ref = React.useRef(null)
      const latest = React.useRef(action)
      latest.current = action
      React.useEffect(() => {
        const node = ref.current
        const button = node !== null && typeof node.closest === 'function' ? node.closest('button') : null
        if (button === null) return undefined
        button.setAttribute('data-qols-row', 'true')
        if (mode === 'dialog') button.setAttribute('aria-haspopup', 'dialog')
        function activate(event) {
          event.preventDefault()
          event.stopPropagation()
          try {
            latest.current()
          } catch (error) {
            console.error('[qols] sidebar row action failed', error)
          }
        }
        button.addEventListener('click', activate)
        return () => {
          button.removeEventListener('click', activate)
          button.removeAttribute('data-qols-row')
          button.removeAttribute('aria-haspopup')
          button.removeAttribute('aria-expanded')
          button.removeAttribute('aria-pressed')
          button.removeAttribute('data-qols-open')
        }
      }, [mode])
      React.useEffect(() => {
        const node = ref.current
        const button = node !== null && typeof node.closest === 'function' ? node.closest('button') : null
        if (button === null) return
        if (mode === 'dialog') button.setAttribute('aria-expanded', expanded === true ? 'true' : 'false')
        else button.setAttribute('aria-pressed', expanded === true ? 'true' : 'false')
        button.setAttribute('data-qols-open', expanded === true ? 'true' : 'false')
      }, [expanded, mode])
      return ref
    }

    /** Panel-list row: opens Prompt Studio as an overlay, never as a panel. */
    function StudioPanelGlyph(props) {
      const open = useStudioOpen()
      const size = props !== null && typeof props === 'object' && Number.isFinite(props.size) ? props.size : 18
      const ref = usePanelRowAction(() => setStudioOpen(!studioOpen), open, 'dialog')
      return h('span', { ref, className: 'qols-row-glyph' }, h(StudioGlyph, { size }))
    }

    /** Wide overlay that hosts the whole Prompt Studio editor. */
    function StudioDialog(props) {
      const open = props !== null && typeof props === 'object' && props.open === true
      const onClose = props !== null && typeof props === 'object' && typeof props.onClose === 'function' ? props.onClose : () => {}
      const panel = useModalFocus(open, onClose)
      if (!open) return null
      return h('div', {
        className: 'qols-dialog-overlay',
        role: 'presentation',
      },
      h('div', {
        className: 'qols-dialog qols-studio-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'qols-studio-dialog-title',
        tabIndex: -1,
        ref: panel,
        onClick: (event) => { event.stopPropagation() },
      },
      h('div', { className: 'qols-dialog-head qols-studio-dialog-head' },
        h('span', { className: 'qols-studio-dialog-mark', 'aria-hidden': true }, h(StudioGlyph, { size: 18 })),
        h('div', { className: 'qols-studio-dialog-heading' },
          h('div', { className: 'qols-dialog-title', id: 'qols-studio-dialog-title' }, t('studioTitle')),
          h('p', { className: 'qols-studio-dialog-subtitle' }, t('studioLead')),
        ),
        h('button', { type: 'button', className: 'qols-dialog-close', 'aria-label': t('close'), title: t('close'), onClick: onClose },
          h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' },
            h('path', { d: 'M4 4l8 8M12 4l-8 8', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round' }),
          ),
        ),
      ),
      h('div', { className: 'qols-dialog-body qols-studio-dialog-body' }, h(StudioPanel, { inDialog: true, onClose })),
      ),
      )
    }

    /**
     * Plugins that pair well with QoLs. The list is fixed on purpose: it is a
     * short recommendation, not a second marketplace. Install/remove goes
      * through the host pluginManager service, so profile wiring stays in one place.
     */
    const LIKED_PLUGINS = [
      {
        name: 'billion-context',
        title: 'billion-context',
        url: 'https://github.com/ranxianglei/billion-context',
        descriptionKey: 'likedBillionContext',
      },
      {
        name: 'dsh-better-sidebar',
        title: 'Better Sidebar',
        url: 'https://github.com/omdsh-dev/DSH-better-sidebar',
        descriptionKey: 'likedBetterSidebar',
      },
      {
        name: 'dsh-windows-mcp',
        title: 'Windows MCP',
        url: 'https://github.com/helloHub1212/dsh-windows-mcp',
        descriptionKey: 'likedWindowsMcp',
      },
      {
        name: 'dsh-manage-session',
        title: 'Manage Session',
        url: 'https://github.com/drscrewdriver/dsh-manage-session',
        descriptionKey: 'likedManageSession',
      },
      {
        name: 'dshmarket',
        title: 'DSH Market',
        url: 'https://github.com/dsh-market/dsh-market',
        descriptionKey: 'likedDshMarket',
      },
    ]

    let likedUpdatesCache = null
    let likedUpdatesInflight = null

    /**
     * Version lookup is manual: the settings page asks for it only when the
     * user presses "Check for updates". Re-checks bypass dshmarket's cache.
     */
    function loadLikedUpdates(force = false) {
      if (!force && likedUpdatesCache !== null) return Promise.resolve(likedUpdatesCache)
      if (!force && likedUpdatesInflight !== null) return likedUpdatesInflight
      const request = getJson('/api/dsh-qols/liked/updates').then((payload) => {
        likedUpdatesCache = payload !== null && typeof payload === 'object' && payload.updates !== null && typeof payload.updates === 'object'
          ? payload.updates
          : {}
        return likedUpdatesCache
      }).catch(() => {
        likedUpdatesCache = null
        return null
      }).finally(() => {
        likedUpdatesInflight = null
      })
      likedUpdatesInflight = request
      return request
    }

    function LikedPluginsSection() {
      const [installed, setInstalled] = React.useState(null)
      const [activation, setActivation] = React.useState({})
      const [updates, setUpdates] = React.useState(likedUpdatesCache)
      const [busy, setBusy] = React.useState('')
      const [checking, setChecking] = React.useState(false)
      const [note, setNote] = React.useState(null)

      const load = React.useCallback(async () => {
        try {
          const payload = await getJson('/api/dsh-qols/liked/status')
          setInstalled(payload !== null && typeof payload === 'object' && payload.installed !== null && typeof payload.installed === 'object'
            ? payload.installed
            : {})
          setActivation(payload !== null && typeof payload === 'object' && payload.activation !== null && typeof payload.activation === 'object'
            ? payload.activation
            : {})
        } catch (failure) {
          setInstalled({})
          setActivation({})
          setNote({ kind: 'error', text: `${t('likedFailed')}: ${messageOf(failure)}` })
        }
      }, [])

      React.useEffect(() => { void load() }, [load])

      async function checkUpdates() {
        setChecking(true)
        setNote(null)
        try {
          const checked = await loadLikedUpdates(true)
          if (checked === null) {
            setNote({ kind: 'error', text: t('likedCheckFailed') })
            return
          }
          setUpdates(checked)
          const available = Object.values(checked).filter((entry) => entry !== null && typeof entry === 'object'
            && typeof entry.latest === 'string'
            && (entry.updateAvailable === true || entry.heldUpdate !== undefined)).length
          setNote({
            kind: 'ok',
            text: available === 0
              ? t('likedUpToDate')
              : available === 1
                ? t('likedUpdateFound')
                : `${available} ${t('likedUpdatesFound')}`,
          })
        } finally {
          setChecking(false)
        }
      }

      async function run(entry, action) {
        setBusy(entry.name)
        setNote(null)
        try {
          let result = null
          let successText = null
          if (action === 'install') result = await postJson('/api/dsh-qols/liked/install', { name: entry.name })
          else if (action === 'update') {
            const update = updates !== null && typeof updates === 'object' && Object.hasOwn(updates, entry.name) ? updates[entry.name] : null
            const version = update !== null && typeof update === 'object' && typeof update.latest === 'string' ? update.latest : ''
            if (version === '') throw new Error(t('likedUpdateTo'))
            result = await postJson('/api/dsh-qols/liked/update', { name: entry.name, version })
          }
          else if (action === 'toggle') {
            const state = activation[entry.name]
            result = await postJson('/api/dsh-qols/liked/toggle', {
              name: entry.name,
              enabled: state === undefined ? true : state.state === 'disabled',
            })
          } else if (action === 'repair') {
            result = await postJson('/api/dsh-qols/liked/repair', { name: entry.name })
            const already = result !== null && typeof result === 'object' && result.alreadyFixed === true && result.changed !== true
            successText = already ? t('likedRepairAlready') : t('likedRepairRestart')
          } else result = await postJson('/api/dsh-qols/liked/remove', { name: entry.name })
          if (successText === null) {
            const appliedLive = action === 'toggle' && result !== null && typeof result === 'object' && result.restart === false
            successText = appliedLive ? t('likedApplied') : t('likedRestart')
          }
          setNote({ kind: 'ok', text: successText })
          // A version cannot change on a toggle or a local repair; other
          // mutations invalidate the answer, so hide old badges and ask again.
          if (action !== 'toggle' && action !== 'repair') {
            likedUpdatesCache = null
            likedUpdatesInflight = null
            setUpdates({})
          }
          await load()
        } catch (failure) {
          const prefix = action === 'repair' ? t('likedRepairFailed') : t('likedFailed')
          setNote({ kind: 'error', text: `${prefix}: ${messageOf(failure)}` })
        } finally {
          setBusy('')
        }
      }

      const rows = LIKED_PLUGINS.map((entry) => {
        const known = installed !== null && Object.hasOwn(installed, entry.name)
        const version = known ? String(installed[entry.name] ?? '') : ''
        const installedLabel = version === '' ? t('likedInstalled') : `${t('likedInstalled')} ${version}`
        const state = activation[entry.name]
        const active = state === undefined ? true : state.state !== 'disabled'
        const update = updates !== null && Object.hasOwn(updates, entry.name) ? updates[entry.name] : null
        const hasUpdate = update !== null && typeof update === 'object'
          && typeof update.latest === 'string'
          && (update.updateAvailable === true || update.heldUpdate !== undefined)
        const actions = []
        if (known) {
          actions.push(h('button', {
            key: 'toggle',
            type: 'button',
            className: 'qols-switch',
            role: 'switch',
            'aria-checked': active ? 'true' : 'false',
            'aria-label': active ? t('likedDeactivate') : t('likedActivate'),
            title: active ? t('likedDeactivate') : t('likedActivate'),
            disabled: busy !== '' || state === undefined,
            onClick: () => { void run(entry, 'toggle') },
          }, h('span', { className: 'qols-switch-thumb', 'aria-hidden': true })))
        }
        if (known && hasUpdate) {
          actions.push(h('button', {
            key: 'update',
            type: 'button',
            className: 'qols-studio-button',
            disabled: busy !== '',
            onClick: () => { void run(entry, 'update') },
          }, busy === entry.name ? t('likedWorking') : t('likedUpdate')))
        }
        if (known && entry.name === 'dsh-manage-session') {
          actions.push(h('button', {
            key: 'repair',
            type: 'button',
            className: 'qols-studio-button',
            'data-action': 'repair',
            disabled: busy !== '',
            title: t('likedRepair'),
            onClick: () => { void run(entry, 'repair') },
          }, busy === entry.name ? t('likedWorking') : t('likedRepair')))
        }
        actions.push(h('button', {
          key: 'install-remove',
          type: 'button',
          className: 'qols-studio-button',
          'data-primary': known ? undefined : 'true',
          'data-danger': known ? 'true' : undefined,
          disabled: busy !== '' || installed === null,
          onClick: () => { void run(entry, known ? 'remove' : 'install') },
        }, busy === entry.name ? t('likedWorking') : known ? t('likedRemove') : t('likedInstall')))
        return h('div', { key: entry.name, className: 'qols-studio-row' },
          h('div', { className: 'qols-studio-main' },
            h('div', { className: 'qols-studio-line' },
              h('span', { className: 'qols-studio-name' }, entry.title),
              h('span', { className: 'qols-studio-badge', 'data-tone': known ? 'success' : undefined }, installed === null ? t('likedChecking') : known ? installedLabel : t('likedNotInstalled')),
              hasUpdate ? h('span', { className: 'qols-studio-badge', 'data-tone': 'warn' }, `${t('likedUpdateTo')} ${update.latest}`) : null,
            ),
            h('p', { className: 'qols-studio-desc', title: t(entry.descriptionKey) }, t(entry.descriptionKey)),
            h('a', {
              className: 'qols-liked-repo',
              href: entry.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              title: entry.url,
              'aria-label': `${t('likedRepo')}: ${entry.title}`,
            }, entry.url.replace(/^https?:\/\//, '')),
          ),
          h('div', { className: 'qols-studio-actions' }, actions),
        )
      })

      return h('div', { className: 'qols-settings' },
        h('header', { className: 'qols-page-head qols-liked-head' },
          h('div', { className: 'qols-liked-head-copy' },
            h('h2', { className: 'qols-page-title' }, t('likedTitle')),
            h('p', { className: 'qols-page-desc' }, t('likedHint')),
          ),
          h('button', {
            type: 'button',
            className: 'qols-studio-button',
            disabled: checking,
            onClick: () => { void checkUpdates() },
          }, checking ? t('likedCheckingUpdates') : t('likedCheckUpdates')),
        ),
        h('div', { className: 'qols-liked-list' }, rows),
        note !== null ? h('div', { className: note.kind === 'ok' ? 'qols-dialog-ok' : 'qols-dialog-error' }, note.text) : null,
      )
    }


    /** Human date for one GitHub release. */
    function releaseDate(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    }

    /** Short date and time for the cache's last refresh. */
    function releaseUpdated(iso) {
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    }

    /** Accept only safe http(s) URLs from payloads and markdown notes. */
    function safeReleaseUrl(value) {
      if (typeof value !== 'string' || value.trim() === '') return null
      const text = value.trim()
      if (!/^https?:\/\//i.test(text)) return null
      try {
        const url = new URL(text)
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
        return url.href
      } catch {
        return null
      }
    }

    /**
     * Render one line of release-note markdown as React nodes. No HTML is ever
     * injected: only text, safe links, inline code and emphasis nodes.
     */
    function releaseInline(text, prefix) {
      const source = String(text ?? '')
      const nodes = []
      let plain = ''
      let index = 0
      let key = 0
      const flush = () => {
        if (plain !== '') {
          nodes.push(plain)
          plain = ''
        }
      }
      const add = (node) => {
        flush()
        nodes.push(node)
        key += 1
      }
      while (index < source.length) {
        const rest = source.slice(index)
        const code = /^`([^`]+)`/.exec(rest)
        if (code !== null) {
          add(h('code', { key: prefix + '-i' + key, className: 'qols-release-code' }, code[1]))
          index += code[0].length
          continue
        }
        const bold = /^\*\*([^*\n]+)\*\*/.exec(rest)
        if (bold !== null) {
          add(h('strong', { key: prefix + '-i' + key, className: 'qols-release-strong' }, releaseInline(bold[1], prefix + '-b' + key)))
          index += bold[0].length
          continue
        }
        const italic = /^\*([^*\n]+)\*/.exec(rest)
        if (italic !== null) {
          add(h('em', { key: prefix + '-i' + key }, releaseInline(italic[1], prefix + '-e' + key)))
          index += italic[0].length
          continue
        }
        const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/.exec(rest)
        if (link !== null) {
          const href = safeReleaseUrl(link[2])
          if (href !== null) add(h('a', { key: prefix + '-i' + key, href, target: '_blank', rel: 'noopener noreferrer' }, releaseInline(link[1], prefix + '-a' + key)))
          else add(link[1])
          index += link[0].length
          continue
        }
        const bare = /^https?:\/\/[^\s<>()]+/.exec(rest)
        if (bare !== null) {
          let raw = bare[0]
          let tail = ''
          while (/[.,;:!?]$/.test(raw)) {
            tail = raw.slice(-1) + tail
            raw = raw.slice(0, -1)
          }
          const href = safeReleaseUrl(raw)
          if (href !== null) add(h('a', { key: prefix + '-i' + key, href, target: '_blank', rel: 'noopener noreferrer' }, raw))
          else add(raw)
          if (tail !== '') plain += tail
          index += bare[0].length
          continue
        }
        plain += source[index]
        index += 1
      }
      flush()
      return nodes
    }

    /** Render release-note markdown blocks (headings, lists, paragraphs, fences). */
    function releaseMarkdown(text, baseKey) {
      const lines = String(text ?? '').split('\n')
      const blocks = []
      let index = 0
      let block = 0
      const nextKey = () => baseKey + '-' + (block++)
      while (index < lines.length) {
        const raw = lines[index]
        const trimmed = raw.trim()
        if (trimmed === '') {
          index += 1
          continue
        }
        if (/^```/.test(trimmed)) {
          const code = []
          index += 1
          while (index < lines.length && !/^```/.test(lines[index].trim())) {
            code.push(lines[index])
            index += 1
          }
          if (index < lines.length) index += 1
          blocks.push(h('pre', { key: nextKey(), className: 'qols-release-pre' }, code.join('\n')))
          continue
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed)
        if (heading !== null) {
          const key = nextKey()
          blocks.push(h('h3', { key, className: 'qols-release-h' }, releaseInline(heading[2], key)))
          index += 1
          continue
        }
        const bullet = /^[-*+]\s+/
        const ordered = /^\d+[.)]\s+/
        if (bullet.test(trimmed) || ordered.test(trimmed)) {
          const isOrdered = ordered.test(trimmed)
          const marker = isOrdered ? ordered : bullet
          const items = []
          while (index < lines.length) {
            const current = lines[index].trim()
            if (current === '') break
            const item = marker.exec(current)
            if (item !== null) {
              items.push(current.slice(item[0].length).trim())
              index += 1
              continue
            }
            if (/^(#{1,6}\s|```)/.test(current)) break
            if (items.length > 0) {
              items[items.length - 1] = items[items.length - 1] + ' ' + current
              index += 1
              continue
            }
            break
          }
          const key = nextKey()
          blocks.push(h(isOrdered ? 'ol' : 'ul', { key, className: isOrdered ? 'qols-release-ol' : 'qols-release-ul' },
            items.map((item, itemIndex) => h('li', { key: key + '-' + itemIndex, className: 'qols-release-li' }, releaseInline(item, key + '-' + itemIndex)))))
          continue
        }
        const paragraph = []
        while (index < lines.length) {
          const current = lines[index].trim()
          if (current === '') break
          if (/^(#{1,6}\s|```)/.test(current) || bullet.test(current) || ordered.test(current)) break
          paragraph.push(current)
          index += 1
        }
        if (paragraph.length === 0) {
          index += 1
          continue
        }
        const key = nextKey()
        blocks.push(h('p', { key, className: 'qols-release-p' }, releaseInline(paragraph.join(' '), key)))
      }
      return blocks
    }

    /** Read the chosen language of one release, falling back to the other. */
    function releaseNotesText(notes, language) {
      if (notes === null || typeof notes !== 'object') return ''
      if (language === 'zh' && typeof notes.zh === 'string' && notes.zh !== '') return notes.zh
      if (typeof notes.en === 'string' && notes.en !== '') return notes.en
      if (typeof notes.zh === 'string' && notes.zh !== '') return notes.zh
      return ''
    }

    /**
     * Settings card with the official DSH release notes: installed version,
     * newest release, a refresh button and one expandable entry per GitHub
     * release. Release bodies are rendered as React text, never as HTML.
     */
    function ReleaseNotesPanel() {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [expandedTag, setExpandedTag] = React.useState(null)
      const [lang, setLang] = React.useState('en')

      React.useEffect(() => {
        let cancelled = false
        async function load() {
          setBusy(true)
          try {
            let payload = await getJson(RELEASES_NOTES_ROUTE)
            if (cancelled) return
            if (payload !== null && typeof payload === 'object' && payload.stale === true) {
              try {
                const fresh = await getJson(RELEASES_NOTES_ROUTE + '?refresh=1')
                if (cancelled) return
                if (fresh !== null && typeof fresh === 'object') payload = fresh
              } catch (failure) {
                if (!cancelled) setError(messageOf(failure))
              }
            }
            if (!cancelled && payload !== null && typeof payload === 'object') setData(payload)
          } catch (failure) {
            if (!cancelled) setError(messageOf(failure))
          } finally {
            if (!cancelled) setBusy(false)
          }
        }
        void load()
        return () => { cancelled = true }
      }, [])

      async function refresh() {
        setBusy(true)
        try {
          const payload = await getJson(RELEASES_NOTES_ROUTE + '?refresh=1')
          if (payload === null || typeof payload !== 'object') throw new Error(t('releaseNotesFailed'))
          setData(payload)
          setError('')
        } catch (failure) {
          setError(messageOf(failure))
        } finally {
          setBusy(false)
        }
      }

      const releases = data !== null && Array.isArray(data.releases)
        ? data.releases.filter((item) => item !== null && typeof item === 'object' && typeof item.tag === 'string')
        : []
      const installed = data !== null && data.installed !== null && typeof data.installed === 'object' ? data.installed : {}
      const installedVersion = typeof installed.version === 'string' ? installed.version : ''
      const latest = data !== null && data.latest !== null && typeof data.latest === 'object' ? data.latest : null
      const latestVersion = latest !== null && typeof latest.version === 'string' ? latest.version : ''
      const fetchedAt = data !== null && typeof data.fetchedAt === 'string' ? data.fetchedAt : ''
      const refreshError = data !== null && typeof data.refreshError === 'string' ? data.refreshError : ''
      const sourceUrl = safeReleaseUrl(data !== null ? data.sourceUrl : null) || RELEASES_SOURCE_URL
      const defaultRelease = releases[0] || null
      const selectedRelease = releases.find((item) => item.tag === expandedTag) || defaultRelease
      const effectiveTag = selectedRelease === null ? '' : selectedRelease.tag

      function releaseOptionLabel(release) {
        const version = typeof release.version === 'string' && release.version !== '' ? release.version : release.tag
        const name = typeof release.name === 'string' && release.name !== '' && release.name !== release.tag && release.name !== version ? release.name : ''
        const date = releaseDate(release.publishedAt)
        let label = version
        if (name !== '') label += ' — ' + name
        if (date !== '') label += ' · ' + date
        return label
      }

      const picker = selectedRelease === null ? null : h('div', { className: 'qols-release-picker' },
        h('label', { className: 'qols-release-picker-label', htmlFor: 'qols-release-select' }, t('releaseNotesSelect')),
        h('div', { className: 'qols-release-select-wrap' },
          h('select', {
            id: 'qols-release-select',
            className: 'qols-release-select',
            value: effectiveTag,
            'aria-controls': 'qols-release-panel',
            onChange: (event) => setExpandedTag(event.target.value),
          }, releases.map((release) => h('option', { key: release.tag, value: release.tag }, releaseOptionLabel(release)))),
          h('span', { className: 'qols-release-select-chevron', 'aria-hidden': 'true' },
            h('svg', { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: '1.5', strokeLinecap: 'round', strokeLinejoin: 'round' },
              h('path', { d: 'M4 6l4 4 4-4' }))),
        ),
      )

      let detail = null
      if (selectedRelease !== null) {
        const safeTag = String(selectedRelease.tag).replace(/[^A-Za-z0-9_-]/g, '-')
        const date = releaseDate(selectedRelease.publishedAt)
        const version = typeof selectedRelease.version === 'string' && selectedRelease.version !== '' ? selectedRelease.version : selectedRelease.tag
        const name = typeof selectedRelease.name === 'string' && selectedRelease.name !== '' && selectedRelease.name !== selectedRelease.tag ? selectedRelease.name : ''
        const notes = selectedRelease.notes !== null && typeof selectedRelease.notes === 'object' ? selectedRelease.notes : {}
        const bothLanguages = typeof notes.en === 'string' && notes.en !== '' && typeof notes.zh === 'string' && notes.zh !== ''
        const noteLanguage = lang === 'zh' && typeof notes.zh === 'string' && notes.zh !== '' ? 'zh' : 'en'
        const noteText = releaseNotesText(notes, noteLanguage)
        const releaseUrl = safeReleaseUrl(selectedRelease.htmlUrl) || RELEASES_SOURCE_URL
        detail = h('div', { id: 'qols-release-panel', className: 'qols-release-body' },
          h('div', { className: 'qols-release-selected-head' },
            h('span', { className: 'qols-release-main' },
              h('span', { className: 'qols-release-title-line' },
                h('span', { className: 'qols-release-tag' }, version),
                selectedRelease.current === true ? h('span', { className: 'qols-studio-badge', 'data-tone': 'success' }, t('releaseNotesCurrent')) : null,
                selectedRelease.newer === true ? h('span', { className: 'qols-studio-badge', 'data-source': 'project' }, t('releaseNotesNewer')) : null,
                selectedRelease.prerelease === true ? h('span', { className: 'qols-studio-badge', 'data-tone': 'warn' }, t('releaseNotesPrerelease')) : null,
              ),
              name !== '' || date !== ''
                ? h('span', { className: 'qols-release-sub' },
                  name !== '' ? h('span', { className: 'qols-release-name' }, name) : null,
                  date !== '' ? h('span', { className: 'qols-release-date' }, date) : null,
                )
                : null,
            ),
          ),
          h('div', { className: 'qols-release-body-head' },
            bothLanguages
              ? h('div', { className: 'qols-release-lang', role: 'group', 'aria-label': t('releaseNotesLanguage') },
                h('button', {
                  type: 'button',
                  className: 'qols-release-lang-button',
                  'aria-pressed': noteLanguage === 'en' ? 'true' : 'false',
                  onClick: () => setLang('en'),
                }, 'EN'),
                h('button', {
                  type: 'button',
                  className: 'qols-release-lang-button',
                  'aria-pressed': noteLanguage === 'zh' ? 'true' : 'false',
                  onClick: () => setLang('zh'),
                }, '中文'),
              )
              : null,
            h('a', {
              className: 'qols-release-link',
              href: releaseUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, t('releaseNotesOpenGithub')),
          ),
          noteText !== ''
            ? h('div', { className: 'qols-release-notes' }, releaseMarkdown(noteText, 'qols-release-' + safeTag))
            : h('p', { className: 'qols-release-no-notes' }, t('releaseNotesEmptyBody')),
        )
      }

      return h('section', { className: 'qols-card qols-release-notes-card', 'aria-labelledby': 'qols-release-notes-title' },
        h('div', { className: 'qols-release-head' },
          h('h4', { className: 'qols-feature-title', id: 'qols-release-notes-title' }, t('releaseNotesTitle')),
          h('div', { className: 'qols-release-actions' },
            h('a', {
              className: 'qols-release-source',
              href: sourceUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, t('releaseNotesGithub')),
            h('button', {
              type: 'button',
              className: 'qols-feature-edit qols-release-refresh',
              disabled: busy,
              onClick: () => { void refresh() },
            }, busy ? t('releaseNotesRefreshing') : t('releaseNotesRefresh')),
          ),
        ),
        h('p', { className: 'qols-feature-desc' }, t('releaseNotesHint')),
        error !== '' ? h('p', { className: 'qols-dialog-error qols-studio-note', role: 'status' }, t('releaseNotesFailed') + ': ' + error) : null,
        refreshError !== '' ? h('p', { className: 'qols-dialog-error qols-studio-note', role: 'status' }, t('releaseNotesRefreshFailed') + ': ' + refreshError) : null,
        data !== null
          ? h('div', { className: 'qols-release-summary' },
            h('span', { className: 'qols-release-chip' },
              h('span', { className: 'qols-release-chip-label' }, t('releaseNotesInstalled')),
              h('span', { className: 'qols-release-chip-value' }, installedVersion !== '' ? installedVersion : '—'),
            ),
            installedVersion === '' ? h('span', { className: 'qols-studio-hint' }, t('releaseNotesInstalledUnknown')) : null,
            latestVersion !== ''
              ? h('span', { className: 'qols-release-chip' },
                h('span', { className: 'qols-release-chip-label' }, t('releaseNotesLatest')),
                h('span', { className: 'qols-release-chip-value' }, latestVersion),
              )
              : null,
            releaseUpdated(fetchedAt) !== ''
              ? h('span', { className: 'qols-release-chip' },
                h('span', { className: 'qols-release-chip-label' }, t('releaseNotesUpdated')),
                h('span', { className: 'qols-release-chip-value' }, releaseUpdated(fetchedAt)),
              )
              : null,
          )
          : null,
        data === null
          ? (busy || error === ''
            ? h('div', { className: 'qols-studio-skeleton', role: 'status', 'aria-label': t('releaseNotesLoading') }, h('span'), h('span'), h('span'))
            : null)
          : releases.length === 0
            ? h(StudioEmpty, { icon: 'releases', text: t('releaseNotesEmpty') })
            : h('div', { className: 'qols-release-view' }, picker, detail),
      )
    }


    function QolsSettings() {
      // Prompt Studio stays reachable from its sidebar row and overlay; it has no settings card.
      return h('div', { className: 'qols-settings' },
        h('header', { className: 'qols-page-head' },
          h('h2', { className: 'qols-page-title' }, t('pageTitle')),
          h('p', { className: 'qols-page-desc' }, t('pageHint')),
        ),
        h('div', { className: 'qols-stack' },
          h(UsageSettings),
          h(ReleaseNotesPanel),
          h(DiagnosticsPanel),
        ),
      )
    }

    function apply(ctx) {
      // A hot reload can evaluate this bundle twice in one page. Without a
      // guard the second pass registers every slot again, and the sidebar ends
      // up with two identical icons. The flag is released on dispose so a real
      // re-mount still works.
      if (globalThis.__qolsClientApplied === true) {
        console.log('[qols] client bundle already applied, skipping the second pass')
        return
      }
      globalThis.__qolsClientApplied = true
      ctx.effect(() => () => {
        globalThis.__qolsClientApplied = false
      }, 'qols client applied flag')
      ensureStyle()
      try {
        ctx.effect(() => {
          const disposers = []
          for (const id of Object.keys(DICTS)) {
            try { disposers.push(ctx.locale.register(NS, id, DICTS[id])) } catch (error) {
              console.error('[qols] locale registration skipped', error)
            }
          }
          const bound = ctx.locale.bind(NS)
          t = (key) => {
            try {
              const value = bound(key)
              if (typeof value === 'string' && value !== '' && value !== key) return value
            } catch (error) {
              console.error('[qols] locale lookup failed', error)
            }
            return english(key)
          }
          return () => {
            t = english
            for (const dispose of disposers) dispose()
          }
        }, 'qols locale')
      } catch (error) {
        console.error('[qols] locale failed', error)
      }

      // Prompt Studio's "create via chat" hands a ready questionnaire to a fresh Session.
      // Replace the draft so clicking another section swaps the questionnaire instead of
      // stacking a second copy on top of the first.
      // Resolve the optional uiWorkspace service per click: it is not in our inject list,
      // and looking it up here keeps QoLs loadable on a host that does not provide it.
      studioChat = (prompt) => {
        try {
          const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace
          if (workspace === null || typeof workspace !== 'object' || typeof workspace.startSession !== 'function') return false
          const started = workspace.startSession(undefined, { prompt, whenDraftExists: 'replace' })
          if (started !== null && typeof started === 'object' && typeof started.catch === 'function') {
            started.catch((error) => { console.error('[qols] studio chat failed', error) })
          }
          return true
        } catch (error) {
          console.error('[qols] studio chat failed', error)
          return false
        }
      }

      // Prompt Studio is an overlay, not a main panel: `shell.overlay` paints above
      // every column, so opening the studio never unmounts the conversation behind
      // it. The old approach needed a `main` registration, a remembered panel id and
      // a restore call on close; none of that exists now.
      try {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'qols-studio-overlay',
          order: 10,
          label: () => t('studioTitle'),
        }, StudioOverlay))
      } catch (error) {
        console.error('[qols] prompt studio overlay failed', error)
      }

      // Prompt Studio's row lives in the panel list above Workspaces, next to
      // Plugins and Automation tasks. It is a row, not a panel: `usePanelRowAction`
      // stops the row's own `selectPanel` call and opens the overlay instead.
      try {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'qols-prompt-studio',
          order: 13,
          label: () => t('studioTitle'),
        }, StudioPanelGlyph))
      } catch (error) {
        console.error('[qols] prompt studio panel row failed', error)
      }

      try {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'qols',
          order: 80,
          label: () => t('nav'),
        }, QolsSettings))
      } catch (error) {
        console.error('[qols] settings section failed', error)
      }

      try {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'qols-liked-plugins',
          order: 81,
          label: () => t('likedNav'),
        }, LikedPluginsSection))
      } catch (error) {
        console.error('[qols] liked plugins section failed', error)
      }

      // Version lookup is manual: the Liked plugins tab has a "Check for
      // updates" button. Do not spend a request on every page session.

      // Agent selector for the chat composer. The built-in DSH preset chip hides
      // once a chat has started, so QoLs keeps its own menu visible: "No agent"
      // selects the default DSH preset, custom experts and DSH presets follow.
      // A personal expert is saved against the current session and injected on
      // every turn without a new chat. A started chat cannot switch built-in
      // DSH presets in place, so those (and the default mode) still open a new
      // chat with the chosen preset (clearPreviousDraft stays false).
      try {
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'qols-agent-picker',
          order: 40,
          label: () => t('agentPickerLabel'),
          inject: (sessionId) => ({
            select: async (id) => {
              try {
                const remote = typeof ctx.get === 'function' ? ctx.get('remote') : ctx.remote
                const service = remote !== null && typeof remote === 'object' ? remote.agentPresets : null
                if (service === null || typeof service !== 'object' || typeof service.select !== 'function') {
                  return { ok: false, error: t('agentPickerSelectFailed') }
                }
                const result = await service.select(sessionId, id)
                if (result !== null && typeof result === 'object' && result.ok === true) return { ok: true, value: result.value }
                const failure = result !== null && typeof result === 'object' && result.error !== null && typeof result.error === 'object' ? result.error : null
                const message = failure !== null && typeof failure.message === 'string' && failure.message !== '' ? failure.message : t('agentPickerSelectFailed')
                return { ok: false, error: message, code: failure !== null && typeof failure.code === 'string' ? failure.code : undefined }
              } catch (failure) {
                const message = failure !== null && typeof failure === 'object' && typeof failure.message === 'string' && failure.message !== '' ? failure.message : t('agentPickerSelectFailed')
                return { ok: false, error: message }
              }
            },
            startWith: async (id) => {
              try {
                const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace
                if (workspace === null || typeof workspace !== 'object' || typeof workspace.startSession !== 'function') {
                  return { ok: false, error: t('agentPickerSelectFailed') }
                }
                await workspace.startSession(undefined, { agentPreset: id, clearPreviousDraft: false })
                return { ok: true }
              } catch (failure) {
                const message = failure !== null && typeof failure === 'object' && typeof failure.message === 'string' && failure.message !== '' ? failure.message : t('agentPickerSelectFailed')
                return { ok: false, error: message }
              }
            },
            setExpert: async (id) => {
              try {
                if (sessionId === '') return { ok: false, error: t('agentPickerSelectFailed') }
                const payload = await postJson(STUDIO_EXPERT_ROUTE, {
                  sessionId,
                  agentId: typeof id === 'string' && id !== '' ? id : null,
                })
                if (payload !== null && typeof payload === 'object' && payload.ok === true) {
                  return { ok: true, expert: payload.expert !== undefined ? payload.expert : null }
                }
                const message = payload !== null && typeof payload === 'object' && typeof payload.error === 'string' && payload.error !== '' ? payload.error : t('agentPickerSelectFailed')
                return { ok: false, error: message }
              } catch (failure) {
                const message = failure !== null && typeof failure === 'object' && typeof failure.message === 'string' && failure.message !== '' ? failure.message : t('agentPickerSelectFailed')
                return { ok: false, error: message }
              }
            },
          }),
        }, QolsAgentPicker))
      } catch (error) {
        console.error('[qols] agent picker failed', error)
      }

      // The live cost sits in the composer tool row, directly under the running
      // status line: the chat flow renders "Deep diving for …" from shipped code
      // with no slot inside it, so this is the closest surface that is visible
      // for the whole run.
      try {
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'qols-live-cost',
          order: 50,
          label: () => t('usageTurn'),
        }, LiveTurnCost))
      } catch (error) {
        console.error('[qols] live cost chip failed', error)
      }

      try {
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'qols-usage',
          order: 0,
          label: () => t('usageTitle'),
        }, UsageCard))
      } catch (error) {
        console.error('[qols] usage card failed', error)
      }

      try {
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'qols-usage-turn',
          order: 20,
        }, TurnCost))
      } catch (error) {
        console.error('[qols] turn cost failed', error)
      }

    }

    return { inject: ['slots', 'locale'], apply }
  },
})
