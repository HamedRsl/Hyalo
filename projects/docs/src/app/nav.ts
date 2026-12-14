/** One link in the docs sidebar. */
export interface NavItem {
  readonly path: string;
  readonly label: string;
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
      { path: '/components/card-stack', label: '3D card stack' },
      { path: '/components/hotspot', label: '3D hotspot' },
      { path: '/components/accordion', label: 'Accordion' },
      { path: '/components/action-sheet', label: 'Action sheet' },
      { path: '/components/alert', label: 'Alert and inline message' },
      { path: '/components/aspect-ratio', label: 'Aspect ratio' },
      { path: '/components/avatar', label: 'Avatar and avatar group' },
      { path: '/components/badge', label: 'Badge, tag and chip' },
      { path: '/components/bento', label: 'Bento grid' },
      { path: '/components/border-beam', label: 'Border beam' },
      { path: '/components/bottom-sheet', label: 'Bottom sheet' },
      { path: '/components/breadcrumb', label: 'Breadcrumb' },
      { path: '/components/button', label: 'Button' },
      { path: '/components/button-group', label: 'Button group' },
      { path: '/components/scheduler', label: 'Calendar and scheduler' },
      { path: '/components/card', label: 'Card' },
      { path: '/components/carousel', label: 'Carousel' },
      { path: '/components/chapter-nav', label: 'Chapter navigation' },
      { path: '/components/chart', label: 'Charts' },
      { path: '/components/chat', label: 'Chat and message list' },
      { path: '/components/checkbox-radio-switch', label: 'Checkbox, radio, switch' },
      { path: '/components/code-block', label: 'Code block' },
      { path: '/components/combobox', label: 'Combobox' },
      { path: '/components/command', label: 'Command palette' },
      { path: '/components/context-menu', label: 'Context menu' },
      { path: '/components/copy', label: 'Copy and snippet' },
      { path: '/components/dashboard-layout', label: 'Dashboard layout' },
      { path: '/components/data-grid', label: 'Data grid' },
      { path: '/components/date-picker', label: 'Date picker and range' },
      { path: '/components/date-time-picker', label: 'Date-time picker' },
      { path: '/components/description-list', label: 'Description list' },
      { path: '/components/dialog', label: 'Dialog' },
      { path: '/components/divider', label: 'Divider' },
      { path: '/components/drawer', label: 'Drawer' },
      { path: '/components/menu', label: 'Dropdown menu' },
      { path: '/components/status-island', label: 'Dynamic status island' },
      { path: '/components/empty-state', label: 'Empty state' },
      { path: '/components/state', label: 'Error and loading states' },
      { path: '/components/fab', label: 'FAB and speed dial' },
      { path: '/components/filter', label: 'Faceted filter bar' },
      { path: '/components/file-upload', label: 'File upload' },
      { path: '/components/gauge', label: 'Gauge' },
      { path: '/components/dock', label: 'Glass dock' },
      { path: '/components/hover-card', label: 'Hover card' },
      { path: '/components/image-compare', label: 'Image compare' },
      { path: '/components/inline-edit', label: 'Inline editable text' },
      { path: '/components/kanban', label: 'Kanban' },
      { path: '/components/kbd', label: 'Keyboard key' },
      { path: '/components/lightbox', label: 'Lightbox and gallery' },
      { path: '/components/link', label: 'Link' },
      { path: '/components/list', label: 'List and list item' },
      { path: '/components/marquee', label: 'Marquee and logo wall' },
      { path: '/components/masked-input', label: 'Masked and phone input' },
      { path: '/components/mesh', label: 'Mesh background' },
      { path: '/components/meter', label: 'Meter' },
      { path: '/components/tab-bar', label: 'Mobile tab bar' },
      { path: '/components/multi-select', label: 'Multi-select' },
      { path: '/components/navbar', label: 'Navbar' },
      { path: '/components/navigation-menu', label: 'Navigation and mega menu' },
      { path: '/components/notification-center', label: 'Notification center' },
      { path: '/components/number-input', label: 'Number input' },
      { path: '/components/number-ticker', label: 'Number ticker' },
      { path: '/components/keypad', label: 'Numeric keypad' },
      { path: '/components/otp', label: 'OTP and PIN' },
      { path: '/components/pagination', label: 'Pagination' },

      { path: '/components/progress', label: 'Progress and spinner' },
      { path: '/components/progressive-blur', label: 'Progressive blur' },
      { path: '/components/pull-refresh', label: 'Pull to refresh' },
      { path: '/components/rating', label: 'Rating' },
      { path: '/components/refraction', label: 'Refraction surface' },
      { path: '/components/rich-text', label: 'Rich text editor' },
      { path: '/components/scroll-area', label: 'Scroll area' },
      { path: '/components/scroll-to-top', label: 'Scroll to top' },
      { path: '/components/search-field', label: 'Search field' },
      { path: '/components/select', label: 'Select' },
      { path: '/components/selectable-card', label: 'Selectable cards' },
      { path: '/components/sidebar', label: 'Sidebar' },
      { path: '/components/skeleton', label: 'Skeleton' },
      { path: '/components/slide-confirm', label: 'Slide to confirm' },
      { path: '/components/slider', label: 'Slider and range' },
      { path: '/components/sparkline', label: 'Sparkline' },
      { path: '/components/split-text', label: 'Split-text reveal' },
      { path: '/components/splitter', label: 'Splitter' },
      { path: '/components/stat', label: 'Stat and KPI' },
      { path: '/components/stepper', label: 'Stepper' },
      { path: '/components/swipe-actions', label: 'Swipe actions' },
      { path: '/components/swipe-deck', label: 'Swipe deck' },
      { path: '/components/table', label: 'Table' },
      { path: '/components/tabs', label: 'Tabs and segmented' },
      { path: '/components/text-field', label: 'Text field' },
      { path: '/components/time-picker', label: 'Time picker and slots' },
      { path: '/components/timeline', label: 'Timeline' },
      { path: '/components/toast', label: 'Toast' },
      { path: '/components/tooltip-popover', label: 'Tooltip and popover' },
      { path: '/components/tree-table', label: 'Tree table' },
      { path: '/components/tree', label: 'Tree view' },
      { path: '/components/virtual-list', label: 'Virtual list' },
      { path: '/components/virtual-scroller', label: 'Virtual scroller' },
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
