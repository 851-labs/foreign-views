declare module "@babel/core" {
  export function transformSync(source: string, options: object): { code?: string } | null;
}
declare module "*.metal" { const source: string; export default source }
