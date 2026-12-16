// Local stand-in for "@hatch/space-sdk/build": bundles the client
// the same way most Space templates expect (client/index.html ->
// client/dist). Requires the `bun-plugin-tailwind` package in the
// consuming project (the real SDK bundles its own Tailwind plugin).
import tailwind from "bun-plugin-tailwind";

export async function buildClient(): Promise<void> {
  const result = await Bun.build({
    entrypoints: ["./client/index.html"],
    outdir: "./client/dist",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [tailwind],
  });
  if (!result.success) {
    console.error(result.logs);
    process.exit(1);
  }
}
