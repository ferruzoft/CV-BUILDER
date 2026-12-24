/** Files Vite inlines as text (`?raw`). */
declare module '*.svg?raw' {
  const text: string;
  export default text;
}
