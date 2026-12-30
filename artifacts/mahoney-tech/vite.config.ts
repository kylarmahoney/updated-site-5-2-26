import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import type { Plugin } from "vite";
import { blogPosts } from "./src/data/blog-posts";
import { faqs } from "./src/data/faqs";

const rawPort = process.env.PORT;
const port = rawPort ? Number(rawPort) : 3000;
const basePath = process.env.BASE_PATH ?? "/";
const siteUrl = "https://www.mahoneytechsolutions.com";

interface SeoPage {
  path: string;
  title: string;
  description: string;
}

const seoPages: SeoPage[] = [
  {
    path: "/",
    title: "Mahoney Tech Solutions | Managed IT & Cybersecurity | Galveston, TX",
    description:
      "Managed IT and cybersecurity for Galveston small businesses — monthly support plans, security training, web design, and same-day computer repair. Call 409-996-3178.",
  },
  {
    path: "/services",
    title: "Services | Mahoney Tech Solutions | Galveston, TX",
    description:
      "IT support services in Galveston, TX — computer repair, Wi-Fi, cybersecurity, printer setup, POS systems, email help, and more. On-site and remote.",
  },
  {
    path: "/about",
    title: "About | Mahoney Tech Solutions | Galveston, TX",
    description:
      "Meet Kylar Mahoney — Galveston-based IT and cybersecurity specialist serving residents and small businesses with honest, reliable tech support.",
  },
  {
    path: "/faq",
    title: "IT Support FAQ | Mahoney Tech Solutions | Galveston, TX",
    description:
      "Answers about Mahoney Tech Solutions services, service areas, on-site fees, POS support, and daily hours in Galveston, Texas.",
  },
  {
    path: "/contact",
    title: "Contact | Mahoney Tech Solutions | Galveston, TX",
    description:
      "Get in touch with Mahoney Tech Solutions in Galveston, TX. Call, text, or fill out the form for IT support and cybersecurity help. Fast response guaranteed.",
  },
  {
    path: "/blog",
    title: "Blog | Mahoney Tech Solutions | Galveston, TX",
    description:
      "Cybersecurity tips, IT advice, and tech news for Galveston small businesses from Mahoney Tech Solutions.",
  },
  ...blogPosts.map((post) => ({
    path: `/blog/${post.slug}`,
    title: `${post.title} | Mahoney Tech Solutions`,
    description: post.excerpt,
  })),
];

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function replaceOrAppend(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace("</head>", `    ${replacement}\n  </head>`);
}

function renderPageHtml(source: string, page: SeoPage): string {
  const canonical =
    page.path === "/" ? `${siteUrl}/` : `${siteUrl}${page.path}/`;
  const title = escapeHtmlAttribute(page.title);
  const description = escapeHtmlAttribute(page.description);
  let html = source.replace(
    /<script id="faq-page-schema" type="application\/ld\+json">[\s\S]*?<\/script>\s*/i,
    "",
  );

  html = replaceOrAppend(html, /<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  html = replaceOrAppend(
    html,
    /<meta\s+name=["']description["'][^>]*>/i,
    `<meta name="description" content="${description}" />`,
  );
  html = replaceOrAppend(
    html,
    /<link\s+rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${canonical}" />`,
  );
  html = replaceOrAppend(
    html,
    /<meta\s+property=["']og:url["'][^>]*>/i,
    `<meta property="og:url" content="${canonical}" />`,
  );
  html = replaceOrAppend(
    html,
    /<meta\s+property=["']og:title["'][^>]*>/i,
    `<meta property="og:title" content="${title}" />`,
  );
  html = replaceOrAppend(
    html,
    /<meta\s+property=["']og:description["'][^>]*>/i,
    `<meta property="og:description" content="${description}" />`,
  );
  html = replaceOrAppend(
    html,
    /<meta\s+name=["']twitter:title["'][^>]*>/i,
    `<meta name="twitter:title" content="${title}" />`,
  );
  html = replaceOrAppend(
    html,
    /<meta\s+name=["']twitter:description["'][^>]*>/i,
    `<meta name="twitter:description" content="${description}" />`,
  );

  if (page.path === "/faq") {
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.a,
        },
      })),
    };
    const schemaScript = `<script id="faq-page-schema" type="application/ld+json">${JSON.stringify(
      faqSchema,
    ).replace(/</g, "\\u003c")}</script>`;
    html = html.replace("</head>", `    ${schemaScript}\n  </head>`);
  }

  return html;
}

function routeSeoPlugin(): Plugin {
  return {
    name: "mahoney-tech-route-seo",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.method !== "GET" || !request.url) {
          next();
          return;
        }

        const pathname =
          new URL(request.url, "http://vite.local").pathname.replace(/\/$/, "") ||
          "/";
        const page = seoPages.find((entry) => entry.path === pathname);
        if (!page || page.path === "/") {
          next();
          return;
        }

        try {
          const source = await readFile(
            path.resolve(import.meta.dirname, "index.html"),
            "utf8",
          );
          const transformed = await server.transformIndexHtml(request.url, source);
          response.statusCode = 200;
          response.setHeader("Content-Type", "text/html; charset=utf-8");
          response.end(renderPageHtml(transformed, page));
        } catch (error) {
          next(error);
        }
      });
    },
    transformIndexHtml: {
      order: "post",
      handler(html, context) {
        const pathname = new URL(context.path, "http://vite.local").pathname.replace(
          /\/$/,
          "",
        ) || "/";
        const page = seoPages.find((entry) => entry.path === pathname);
        return page ? renderPageHtml(html, page) : html;
      },
    },
    async closeBundle() {
      if (process.env.NODE_ENV !== "production") return;
      const outputDir = path.resolve(import.meta.dirname, "dist/public");
      const source = await readFile(path.join(outputDir, "index.html"), "utf8");
      for (const page of seoPages) {
        if (page.path === "/") continue;
        const filePath = path.join(outputDir, page.path.slice(1), "index.html");
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, renderPageHtml(source, page), "utf8");
      }
    },
  };
}

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    routeSeoPlugin(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
