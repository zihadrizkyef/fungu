import { describe, expect, it } from "vitest";
import {
  materializeArtifactAttachmentsForClaude,
  projectInputHistoryAttachments,
} from "../src/app/prompt-input.js";
import { externalAttachmentMetas } from "../src/external-engine/index.js";

describe("gambar tempel di mesin luar (thumbnail bubble)", () => {
  it("materialize untuk Claude menyimpan URI artifact asal sebagai artifactRef", async () => {
    const [attachment] = await materializeArtifactAttachmentsForClaude(
      [{ type: "image", path: "[image #1]", content: "zcode-artifact://s/img" }],
      {
        readToolResultArtifact: async () => ({ content: "data:image/png;base64,AAAA" }),
      } as never,
    );
    expect(attachment?.content).toBe("data:image/png;base64,AAAA");
    expect(attachment?.artifactRef).toBe("zcode-artifact://s/img");
  });

  it("ref meta memakai URI artifact, bukan placeholder path '[image #1]'", () => {
    const [viaRef, viaContent] = externalAttachmentMetas([
      {
        type: "image",
        path: "[image #1]",
        content: "data:image/png;base64,AAAA",
        artifactRef: "zcode-artifact://s/img",
      },
      { type: "image", path: "[image #2]", content: "zcode-artifact://s/img2" },
    ]);
    expect(viaRef?.ref).toBe("zcode-artifact://s/img");
    expect(viaContent?.ref).toBe("zcode-artifact://s/img2");
  });
});

describe("projectInputHistoryAttachments", () => {
  it("只把 legacy input history 支持的附件投影到存储契约", () => {
    expect(
      projectInputHistoryAttachments([
        {
          content: "zcode-artifact://session/image",
          path: "[image #1]",
          type: "image",
        },
        {
          content: "data:video/mp4;base64,dmlkZW8=",
          path: "[video #1]",
          type: "video",
        },
        {
          path: "/tmp/notes.txt",
          sourceKind: "clipboard-text",
          type: "file",
        },
        {
          content: "https://example.com",
          type: "url",
        },
      ]),
    ).toEqual([
      {
        content: "zcode-artifact://session/image",
        path: "[image #1]",
        type: "image",
      },
      {
        path: "/tmp/notes.txt",
        type: "file",
      },
      {
        content: "https://example.com",
        type: "url",
      },
    ]);
  });

  it("没有可持久化附件时返回 undefined", () => {
    expect(
      projectInputHistoryAttachments([
        {
          content: "data:video/mp4;base64,dmlkZW8=",
          type: "video",
        },
      ]),
    ).toBeUndefined();
  });
});
