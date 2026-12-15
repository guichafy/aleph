import { type ComponentProps, memo, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { type Options } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import type { RepositoryInfo } from "@/shared/github-rpc";
import { rpc } from "../providers/rpc";
import "./github-readme.css";

// Only the image component may load resources from README markup.
const schema: Options = {
	tagNames: [
		"a",
		"b",
		"blockquote",
		"br",
		"code",
		"del",
		"details",
		"div",
		"em",
		"h1",
		"h2",
		"h3",
		"h4",
		"h5",
		"h6",
		"hr",
		"i",
		"img",
		"input",
		"kbd",
		"li",
		"ol",
		"p",
		"pre",
		"s",
		"strong",
		"sub",
		"summary",
		"sup",
		"table",
		"tbody",
		"td",
		"th",
		"thead",
		"tr",
		"ul",
	],
	attributes: {
		a: ["href"],
		img: ["src", "alt", "title", "width", "height"],
		p: [["align", "center", "left", "right"]],
		div: [["align", "center", "left", "right"]],
		ol: ["start"],
		input: [["type", "checkbox"], "checked", "disabled"],
	},
	strip: ["script", "style", "iframe", "object", "svg", "template"],
};

function readmeUrl(href: string | undefined, info: RepositoryInfo) {
	if (!href) return;
	const repo = `https://github.com/${info.fullName}/`;
	try {
		const url = new URL(
			href,
			href.startsWith("#")
				? repo
				: `${repo}blob/${encodeURIComponent(info.branch || "HEAD")}/`,
		);
		if (url.protocol === "https:" || url.protocol === "http:") return url.href;
	} catch {
		// Keep malformed links readable as text.
	}
}

function imageSource(src: string, info: RepositoryInfo) {
	try {
		const url = new URL(src, "https://repository.invalid/");
		if (url.protocol !== "https:" || url.username || url.password) return;
		if (url.hostname === "github.com") {
			const match = url.pathname.match(
				/^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/,
			);
			if (match) {
				url.hostname = "raw.githubusercontent.com";
				url.pathname = `/${match[1]}/${match[2]}`;
			}
		}
		const branch = (info.branch || "HEAD")
			.split("/")
			.map(encodeURIComponent)
			.join("/");
		const prefix = `/${info.fullName}/${branch}/`;
		if (
			info.private &&
			url.hostname === "raw.githubusercontent.com" &&
			url.pathname.startsWith(prefix)
		)
			return { path: decodeURIComponent(url.pathname.slice(prefix.length)) };
		if (url.hostname !== "repository.invalid") return { src: url.href };
		if (info.private)
			return { path: decodeURIComponent(url.pathname.slice(1)) };
		return {
			src: `https://raw.githubusercontent.com/${info.fullName}/${branch}${url.pathname}${url.search}${url.hash}`,
		};
	} catch {
		return;
	}
}

function ReadmeImage({
	src,
	alt,
	title,
	width,
	height,
	info,
	repoRef,
}: ComponentProps<"img"> & { info: RepositoryInfo; repoRef: string }) {
	const image =
		typeof src === "string" && src ? imageSource(src, info) : undefined;
	const path = image?.path;
	const [data, setData] = useState<string | null>();
	const [failed, setFailed] = useState(false);
	const placeholder = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		if (!path) return;
		let active = true;
		function load(path: string) {
			rpc.request
				.githubReadmeImage({ ref: repoRef, path })
				.catch(() => null)
				.then((result) => {
					if (active) setData(result);
				});
		}
		let observer: IntersectionObserver | undefined;
		if (placeholder.current && typeof IntersectionObserver !== "undefined") {
			observer = new IntersectionObserver((entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					observer?.disconnect();
					load(path);
				}
			});
			observer.observe(placeholder.current);
		} else load(path);
		return () => {
			active = false;
			observer?.disconnect();
		};
	}, [path, repoRef]);
	const url = image?.src ?? data;
	if (!url || failed)
		return (
			<span ref={placeholder}>
				{alt || (path && data === undefined ? "…" : "")}
			</span>
		);
	return (
		<img
			loading="lazy"
			decoding="async"
			referrerPolicy="no-referrer"
			src={url}
			alt={alt ?? ""}
			title={title}
			width={width}
			height={height}
			style={
				!width && Number(height) > 0
					? { height: Math.min(Number(height), 1024) }
					: undefined
			}
			onError={() => setFailed(true)}
		/>
	);
}

export default memo(function GitHubReadme({
	repoRef,
	markdown,
	info,
	openUrl,
}: {
	repoRef: string;
	markdown: string;
	info: RepositoryInfo;
	openUrl: (url: string) => void;
}) {
	return (
		<article className="github-readme">
			<Markdown
				remarkPlugins={[remarkGfm]}
				rehypePlugins={[rehypeRaw, [rehypeSanitize, schema]]}
				components={{
					img: (props) => (
						<ReadmeImage {...props} info={info} repoRef={repoRef} />
					),
					a: ({ href, children }) => {
						const url = readmeUrl(href, info);
						return url ? (
							<a
								href={url}
								onClick={(event) => {
									event.preventDefault();
									openUrl(url);
								}}
							>
								{children}
							</a>
						) : (
							children
						);
					},
					table: ({ children }) => (
						<div className="overflow-x-auto">
							<table>{children}</table>
						</div>
					),
				}}
			>
				{markdown}
			</Markdown>
		</article>
	);
});
