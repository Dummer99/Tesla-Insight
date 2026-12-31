<script setup lang="ts">
// 图标雪碧图：来源 design/prototype/src/sprite.html（+ 少量本项目补充图标）
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    style="position: absolute; width: 0; height: 0; overflow: hidden"
    aria-hidden="true"
    focusable="false"
  >
    <symbol id="i-grid" viewBox="0 0 24 24">
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </symbol>
    <symbol id="i-route" viewBox="0 0 24 24">
      <circle cx="6" cy="18.5" r="2.3" />
      <circle cx="18" cy="5.5" r="2.3" />
      <path d="M8.3 18.5h5.2a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7h5.2" />
    </symbol>
    <symbol id="i-bolt" viewBox="0 0 24 24">
      <path d="M13 2.5 4.8 13.6h5.4l-1 7.9 8.2-11.1h-5.4l1-7.9z" />
    </symbol>
    <symbol id="i-battery" viewBox="0 0 24 24">
      <rect x="2.5" y="7" width="16" height="10" rx="3" />
      <path d="M21.5 10.2v3.6" />
      <path d="M6.2 10.5v3M9.8 10.5v3M13.4 10.5v3" />
    </symbol>
    <symbol id="i-stats" viewBox="0 0 24 24">
      <path d="M3 20.5h18" />
      <path d="M6.5 17v-4.5M12 17V7.5M17.5 17V4" />
    </symbol>
    <symbol id="i-car" viewBox="0 0 24 24">
      <path d="M4.5 16v-3.4L6.7 8h10.6l2.2 4.6V16" />
      <path d="M3 16h18" />
      <circle cx="7.6" cy="17.4" r="1.6" />
      <circle cx="16.4" cy="17.4" r="1.6" />
      <path d="M6.7 12.6h10.6" />
    </symbol>
    <symbol id="i-settings" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"
      />
    </symbol>
    <symbol id="i-refresh" viewBox="0 0 24 24">
      <path d="M20 11a8 8 0 0 0-14.6-4.2M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 4.2M20 20v-4h-4" />
    </symbol>
    <symbol id="i-wind" viewBox="0 0 24 24">
      <path d="M3 8h10.5a3 3 0 1 0-2.9-3.8" />
      <path d="M3 12h15a3 3 0 1 1-2.9 3.8" />
      <path d="M3 16h7" />
    </symbol>
    <symbol id="i-pin" viewBox="0 0 24 24">
      <path d="M12 21s7-5.3 7-11a7 7 0 1 0-14 0c0 5.7 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </symbol>
    <symbol id="i-chev-r" viewBox="0 0 24 24">
      <path d="M9 6l6 6-6 6" />
    </symbol>
    <symbol id="i-chev-d" viewBox="0 0 24 24">
      <path d="M6 9l6 6 6-6" />
    </symbol>
    <symbol id="i-arrow-r" viewBox="0 0 24 24">
      <path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />
    </symbol>
    <symbol id="i-arrow-l" viewBox="0 0 24 24">
      <path d="M19.5 12h-15M11 5.5 4.5 12 11 18.5" />
    </symbol>
    <symbol id="i-check" viewBox="0 0 24 24">
      <path d="M20 6.5 9.2 17.3 4 12.1" />
    </symbol>
    <symbol id="i-alert" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.8v5.2M12 16.2h.01" />
    </symbol>
    <symbol id="i-info" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.2M12 7.8h.01" />
    </symbol>
    <symbol id="i-clock" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.2V12l3.2 2" />
    </symbol>
    <symbol id="i-thermo" viewBox="0 0 24 24">
      <path d="M14 14.6V5.2a2 2 0 1 0-4 0v9.4a4 4 0 1 0 4 0z" />
      <path d="M12 9v7" />
    </symbol>
    <symbol id="i-download" viewBox="0 0 24 24">
      <path d="M12 3.5v11.5M7.5 10.5 12 15l4.5-4.5M5 20.5h14" />
    </symbol>
    <symbol id="i-share" viewBox="0 0 24 24">
      <path d="M4.5 12.5V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6.5" />
      <path d="M16 6.5 12 2.5 8 6.5M12 2.5V15" />
    </symbol>
    <symbol id="i-db" viewBox="0 0 24 24">
      <ellipse cx="12" cy="5.5" rx="7.5" ry="3" />
      <path d="M4.5 5.5v13c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-13" />
      <path d="M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3" />
    </symbol>
    <symbol id="i-plug" viewBox="0 0 24 24">
      <path d="M9 2.5V8M15 2.5V8" />
      <path d="M6 8h12v3.2a6 6 0 0 1-12 0V8z" />
      <path d="M12 17.2v4.3" />
    </symbol>
    <symbol id="i-shield" viewBox="0 0 24 24">
      <path d="M12 2.8 4.8 5.7v5.6c0 4.5 3 7.8 7.2 9.6 4.2-1.8 7.2-5.1 7.2-9.6V5.7L12 2.8z" />
      <path d="M9 12.2l2.2 2.2 4-4.2" />
    </symbol>
    <symbol id="i-sun" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="4" />
      <path
        d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"
      />
    </symbol>
    <symbol id="i-moon" viewBox="0 0 24 24">
      <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </symbol>
    <symbol id="i-lock" viewBox="0 0 24 24">
      <rect x="5" y="10.5" width="14" height="10.5" rx="2.8" />
      <path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" />
    </symbol>
    <symbol id="i-layers" viewBox="0 0 24 24">
      <path d="M12 3 3 7.8l9 4.8 9-4.8L12 3z" />
      <path d="M3 12.2l9 4.8 9-4.8M3 16.4l9 4.8 9-4.8" />
    </symbol>
    <symbol id="i-x" viewBox="0 0 24 24">
      <path d="M6 6l12 12M18 6 6 18" />
    </symbol>
    <symbol id="i-plus" viewBox="0 0 24 24">
      <path d="M12 5v14M5 12h14" />
    </symbol>
    <symbol id="i-file" viewBox="0 0 24 24">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </symbol>
    <symbol id="i-nav" viewBox="0 0 24 24">
      <path d="M3.5 11 21 3l-7.5 18-2.2-8-8.3-2z" />
    </symbol>
    <symbol id="i-activity" viewBox="0 0 24 24">
      <path d="M2.5 12h4l2.5-7 5 14 2.5-7h5" />
    </symbol>
    <symbol id="i-trend" viewBox="0 0 24 24">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </symbol>
    <symbol id="i-reset" viewBox="0 0 24 24">
      <path d="M3.5 12a8.5 8.5 0 1 0 2.7-6.2L3.5 8" />
      <path d="M3.5 3.5V8h4.5" />
    </symbol>
    <symbol id="i-sliders" viewBox="0 0 24 24">
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h7M15 18h5" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="13" cy="18" r="2" />
    </symbol>
    <symbol id="i-calendar" viewBox="0 0 24 24">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </symbol>
    <symbol id="i-flag" viewBox="0 0 24 24">
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </symbol>
    <symbol id="i-edit" viewBox="0 0 24 24">
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </symbol>
    <symbol id="i-trash" viewBox="0 0 24 24">
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
      <path d="M10 11v5.5M14 11v5.5" />
    </symbol>
    <symbol id="i-play" viewBox="0 0 24 24">
      <path d="M8 5v14l11-7.5L8 5z" />
    </symbol>
    <symbol id="i-pause" viewBox="0 0 24 24">
      <path d="M8.5 5v14M15.5 5v14" />
    </symbol>
    <symbol id="i-search" viewBox="0 0 24 24">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </symbol>
  </svg>
</template>
