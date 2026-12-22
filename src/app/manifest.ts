import type { MetadataRoute } from "next";
import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return appManifest("loanlens", { description: siteConfig.description, themeColor: "#dce8f3", backgroundColor: "#dce8f3" });
}
