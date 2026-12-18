export function Ico({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  )
}

export const ic = {
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  back: 'M14 6l-6 6 6 6',
  expand: 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5',
  collapse: 'M9 4v5H4M15 4v5h5M4 15h5v5M20 15h-5v5',
  brush: 'M7 17l8-8 3 3-8 8H7v-3zM14 8l2-2 3 3-2 2',
  eraser: 'M6 16l8-8 5 5-8 8H6v-5z',
  fill: 'M7 14c0 3 2 5 5 5s5-2 5-5c0-4-5-9-5-9s-5 5-5 9z',
  select: 'M6 4h5v2H8v3H6V4zm7 0h5v5h-2V6h-3V4zM6 15h2v3h3v2H6v-5zm10 3h-3v2h5v-5h-2v3z',
  shape: 'M5 7h6v6H5zM16 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8z',
  layers: 'M12 4l8 4-8 4-8-4 8-4zM4 13l8 4 8-4M4 17l8 4 8-4',
  chat: 'M5 6h14v9H9l-4 4V6z',
  rect: 'M5 6h14v12H5z',
  ellipse: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z',
  hide: 'M3 12s4-7 9-7 9 7 9 7-4 7-9 7-9-7-9-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  trash: 'M5 7h14M10 7V5h4v2M8 7l1 12h6l1-12',
  add: 'M12 5v14M5 12h14',
}
