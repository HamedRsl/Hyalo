/** Shared taxonomy for component catalog filtering, grouped sidebar navigation, and search. */
export const COMPONENT_CATEGORIES = [
  'Layout and surfaces',
  'Navigation',
  'Forms and inputs',
  'Data display',
  'Feedback and overlays',
  'Media and motion',
  'Mobile and gestures',
] as const;

export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

/** One link in the docs sidebar. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly category?: ComponentCategory;
}

/** A sidebar group. */
export interface NavGroup {
  readonly title: string;
  readonly items: readonly NavItem[];
}

const BASE_NAV: readonly NavGroup[] = [
  {
    title: 'Start',
    items: [
      { path: '/', label: 'Introduction' },
      { path: '/foundations', label: 'Foundations' },
      { path: '/theming', label: 'Theming' },
      { path: '/motion', label: 'Motion and fidelity' },
      { path: '/blocks', label: 'Building blocks' },
      { path: '/motion-layout', label: 'Shared motion and inputs' },
      { path: '/dashboard', label: 'Dashboard demo' },
      { path: '/advanced-forms', label: 'Advanced forms demo' },
      { path: '/pwa', label: 'Progressive web app recipe' },
      { path: '/mobile-patterns', label: 'Mobile app blocks' },
    ],
  },
  {
    title: 'Application blocks',
    items: [
      { path: '/blocks/upload-status', label: 'Upload activity preview' },
      { path: '/blocks/workspace', label: 'Review workspace preview' },
      { path: '/blocks/notifications', label: 'Notification inbox' },
      { path: '/blocks/marketplace-chat', label: 'Marketplace conversation' },
      { path: '/blocks/transfer', label: 'Fintech transfer and keypad' },
    ],
  },
  {
    title: 'Components',
    items: [
      { path: '/components', label: 'All components' },
      { path: '/components/card-stack', label: '3D card stack', category: 'Media and motion' },
      { path: '/components/hotspot', label: '3D hotspot', category: 'Media and motion' },
      { path: '/components/accordion', label: 'Accordion', category: 'Layout and surfaces' },
      { path: '/components/action-sheet', label: 'Action sheet', category: 'Mobile and gestures' },
      {
        path: '/components/alert',
        label: 'Alert and inline message',
        category: 'Feedback and overlays',
      },
      { path: '/components/aspect-ratio', label: 'Aspect ratio', category: 'Layout and surfaces' },
      { path: '/components/avatar', label: 'Avatar and avatar group', category: 'Data display' },
      { path: '/components/badge', label: 'Badge, tag and chip', category: 'Data display' },
      { path: '/components/bento', label: 'Bento grid', category: 'Layout and surfaces' },
      { path: '/components/border-beam', label: 'Border beam', category: 'Layout and surfaces' },
      { path: '/components/bottom-sheet', label: 'Bottom sheet', category: 'Mobile and gestures' },
      { path: '/components/breadcrumb', label: 'Breadcrumb', category: 'Navigation' },
      { path: '/components/button', label: 'Button', category: 'Forms and inputs' },
      { path: '/components/button-group', label: 'Button group', category: 'Forms and inputs' },
      { path: '/components/scheduler', label: 'Calendar and scheduler', category: 'Data display' },
      { path: '/components/card', label: 'Card', category: 'Layout and surfaces' },
      { path: '/components/carousel', label: 'Carousel', category: 'Media and motion' },
      { path: '/components/chapter-nav', label: 'Chapter navigation', category: 'Navigation' },
      { path: '/components/chart', label: 'Charts', category: 'Data display' },
      { path: '/components/chat', label: 'Chat and message list', category: 'Data display' },
      {
        path: '/components/checkbox-radio-switch',
        label: 'Checkbox, radio, switch',
        category: 'Forms and inputs',
      },
      { path: '/components/code-block', label: 'Code block', category: 'Data display' },
      { path: '/components/combobox', label: 'Combobox', category: 'Forms and inputs' },
      { path: '/components/command', label: 'Command palette', category: 'Navigation' },
      { path: '/components/context-menu', label: 'Context menu', category: 'Navigation' },
      { path: '/components/copy', label: 'Copy and snippet', category: 'Forms and inputs' },
      {
        path: '/components/dashboard-layout',
        label: 'Dashboard layout',
        category: 'Layout and surfaces',
      },
      { path: '/components/data-grid', label: 'Data grid', category: 'Data display' },
      {
        path: '/components/date-picker',
        label: 'Date picker and range',
        category: 'Forms and inputs',
      },
      {
        path: '/components/date-time-picker',
        label: 'Date-time picker',
        category: 'Forms and inputs',
      },
      {
        path: '/components/description-list',
        label: 'Description list',
        category: 'Data display',
      },
      { path: '/components/dialog', label: 'Dialog', category: 'Feedback and overlays' },
      { path: '/components/divider', label: 'Divider', category: 'Layout and surfaces' },
      { path: '/components/drawer', label: 'Drawer', category: 'Feedback and overlays' },
      { path: '/components/menu', label: 'Dropdown menu', category: 'Navigation' },
      {
        path: '/components/status-island',
        label: 'Dynamic status island',
        category: 'Feedback and overlays',
      },
      { path: '/components/empty-state', label: 'Empty state', category: 'Feedback and overlays' },
      {
        path: '/components/state',
        label: 'Error and loading states',
        category: 'Feedback and overlays',
      },
      { path: '/components/fab', label: 'FAB and speed dial', category: 'Mobile and gestures' },
      { path: '/components/filter', label: 'Faceted filter bar', category: 'Forms and inputs' },
      { path: '/components/file-upload', label: 'File upload', category: 'Forms and inputs' },
      { path: '/components/gauge', label: 'Gauge', category: 'Data display' },
      { path: '/components/dock', label: 'Glass dock', category: 'Navigation' },
      { path: '/components/hover-card', label: 'Hover card', category: 'Feedback and overlays' },
      { path: '/components/image-compare', label: 'Image compare', category: 'Media and motion' },
      {
        path: '/components/inline-edit',
        label: 'Inline editable text',
        category: 'Forms and inputs',
      },
      { path: '/components/kanban', label: 'Kanban', category: 'Data display' },
      { path: '/components/kbd', label: 'Keyboard key', category: 'Data display' },
      {
        path: '/components/lightbox',
        label: 'Lightbox and gallery',
        category: 'Media and motion',
      },
      { path: '/components/link', label: 'Link', category: 'Navigation' },
      { path: '/components/list', label: 'List and list item', category: 'Data display' },
      {
        path: '/components/marquee',
        label: 'Marquee and logo wall',
        category: 'Media and motion',
      },
      {
        path: '/components/masked-input',
        label: 'Masked and phone input',
        category: 'Forms and inputs',
      },
      { path: '/components/mesh', label: 'Mesh background', category: 'Layout and surfaces' },
      { path: '/components/meter', label: 'Meter', category: 'Data display' },
      { path: '/components/tab-bar', label: 'Mobile tab bar', category: 'Navigation' },
      { path: '/components/multi-select', label: 'Multi-select', category: 'Forms and inputs' },
      { path: '/components/navbar', label: 'Navbar', category: 'Navigation' },
      {
        path: '/components/navigation-menu',
        label: 'Navigation and mega menu',
        category: 'Navigation',
      },
      {
        path: '/components/notification-center',
        label: 'Notification center',
        category: 'Feedback and overlays',
      },
      { path: '/components/number-input', label: 'Number input', category: 'Forms and inputs' },
      { path: '/components/number-ticker', label: 'Number ticker', category: 'Data display' },
      { path: '/components/keypad', label: 'Numeric keypad', category: 'Forms and inputs' },
      { path: '/components/otp', label: 'OTP and PIN', category: 'Forms and inputs' },
      { path: '/components/pagination', label: 'Pagination', category: 'Navigation' },

      {
        path: '/components/progress',
        label: 'Progress and spinner',
        category: 'Feedback and overlays',
      },
      {
        path: '/components/progressive-blur',
        label: 'Progressive blur',
        category: 'Layout and surfaces',
      },
      {
        path: '/components/pull-refresh',
        label: 'Pull to refresh',
        category: 'Mobile and gestures',
      },
      { path: '/components/rating', label: 'Rating', category: 'Forms and inputs' },
      {
        path: '/components/refraction',
        label: 'Refraction surface',
        category: 'Layout and surfaces',
      },
      { path: '/components/rich-text', label: 'Rich text editor', category: 'Forms and inputs' },
      { path: '/components/scroll-area', label: 'Scroll area', category: 'Layout and surfaces' },
      { path: '/components/scroll-to-top', label: 'Scroll to top', category: 'Navigation' },
      { path: '/components/search-field', label: 'Search field', category: 'Forms and inputs' },
      { path: '/components/select', label: 'Select', category: 'Forms and inputs' },
      {
        path: '/components/selectable-card',
        label: 'Selectable cards',
        category: 'Forms and inputs',
      },
      { path: '/components/sidebar', label: 'Sidebar', category: 'Navigation' },
      { path: '/components/skeleton', label: 'Skeleton', category: 'Feedback and overlays' },
      {
        path: '/components/slide-confirm',
        label: 'Slide to confirm',
        category: 'Mobile and gestures',
      },
      { path: '/components/slider', label: 'Slider and range', category: 'Forms and inputs' },
      { path: '/components/sparkline', label: 'Sparkline', category: 'Data display' },
      { path: '/components/split-text', label: 'Split-text reveal', category: 'Media and motion' },
      { path: '/components/splitter', label: 'Splitter', category: 'Layout and surfaces' },
      { path: '/components/stat', label: 'Stat and KPI', category: 'Data display' },
      { path: '/components/stepper', label: 'Stepper', category: 'Navigation' },
      {
        path: '/components/swipe-actions',
        label: 'Swipe actions',
        category: 'Mobile and gestures',
      },
      { path: '/components/swipe-deck', label: 'Swipe deck', category: 'Mobile and gestures' },
      { path: '/components/table', label: 'Table', category: 'Data display' },
      { path: '/components/tabs', label: 'Tabs and segmented', category: 'Navigation' },
      { path: '/components/text-field', label: 'Text field', category: 'Forms and inputs' },
      {
        path: '/components/time-picker',
        label: 'Time picker and slots',
        category: 'Forms and inputs',
      },
      { path: '/components/timeline', label: 'Timeline', category: 'Data display' },
      { path: '/components/toast', label: 'Toast', category: 'Feedback and overlays' },
      {
        path: '/components/tooltip-popover',
        label: 'Tooltip and popover',
        category: 'Feedback and overlays',
      },
      { path: '/components/tree-table', label: 'Tree table', category: 'Data display' },
      { path: '/components/tree', label: 'Tree view', category: 'Data display' },
      { path: '/components/virtual-list', label: 'Virtual list', category: 'Data display' },
      { path: '/components/virtual-scroller', label: 'Virtual scroller', category: 'Data display' },
    ],
  },
];

/**
 * App-specific compositions are editable source, not reusable component contracts.
 * They stay out of the component list, and llms.txt marks their entry points as preview.
 */
export const PREVIEW_PATHS: readonly string[] = [
  '/components/chat',
  '/components/notification-center',
  '/components/keypad',
];

export const NAV: readonly NavGroup[] = BASE_NAV.map((group) =>
  group.title === 'Components'
    ? { ...group, items: group.items.filter((item) => !PREVIEW_PATHS.includes(item.path)) }
    : group,
);

const componentDestinations = (
  NAV.find((group) => group.title === 'Components')?.items ?? []
).filter((item) => item.path !== '/components');

/** Component navigation items grouped by shared category, preserving alphabetical order. */
export const COMPONENT_NAV_GROUPS: readonly NavGroup[] = COMPONENT_CATEGORIES.map((category) => ({
  title: category,
  items: componentDestinations.filter((item) => item.category === category),
}));
