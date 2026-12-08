// listens politely
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) requestAnimationFrame(() => {});
