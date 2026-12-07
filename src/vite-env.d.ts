/// <reference types="vite/client" />

declare module '*.css' {
  const styles: Record<string, string>
  export default styles
}

// Self-hosted font faces (CSS only; the package maps 'latin-500' to latin-500.css)
declare module '@fontsource/*'
