import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { defineApp } from "@lightstart/app";
import { openServedStore } from "@lightstart/app/serve";
import { models } from "@carlos/models/index.ts";
import { stores } from "@carlos/models/stores.ts";
import photoModel from "@carlos/models/photo.ts";
import { Photos, photosService } from "../src/photos.ts";
import { RunResult } from "../host/run.ts";
import { Args } from "../host/service.ts";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);

/** A JPEG header with its SOF0: enough for the size, which is read without decoding. */
const makeJpeg = (width: number, height: number): Buffer => {
  const bytes = [0xff, 0xd8];
  bytes.push(
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  );
  return Buffer.from(bytes);
};

/** A PNG signature and IHDR: enough for the size, which is read without decoding. */
const makePng = (width: number, height: number): Buffer => {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  bytes[25] = 2;
  return bytes;
};

const hasGst = spawnSync("gst-launch-1.0", ["--version"]).status === 0;

/** A home, its Photos, and carlOS's models in memory, for one case. */
const withHome = async (run: (home: string, photos: Photos) => void | Promise<void>): Promise<void> => {
  const home = mkdtempSync(join(tmpdir(), "os-photos-"));
  const store = await openServedStore({ app: defineApp({ name: "photos-test", host: "web", stores }), models, memoryOnly: true });
  const photos = new Photos(home);
  try {
    await run(home, photos);
    await photos.index();
  } finally {
    photos.stop();
    await store.close();
    rmSync(home, { recursive: true, force: true });
  }
};

describe("photos", () => {
  it("writes a JPEG to Pictures and answers its path", async () => {
    await withHome(async (home, photos) => {
      const path = photos.save(jpeg);
      assert.match(path, /^Pictures\/IMG_\d{8}_\d{6}\.jpg$/);
      assert.equal(existsSync(join(home, path)), true);
      assert.deepEqual(readFileSync(join(home, path)), jpeg);
    });
  });

  it("refuses what is not a JPEG", async () => {
    await withHome(async (home, photos) => {
      assert.throws(() => photos.save(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), /JPEG/);
      assert.throws(() => photos.save(Buffer.from([])), /JPEG/);
      assert.equal(existsSync(join(home, "Pictures")), false);
    });
  });

  it("refuses a photo over 30 MB", async () => {
    await withHome(async (_home, photos) => {
      const big = Buffer.alloc(30 * 1024 * 1024 + 1);
      big[0] = 0xff;
      big[1] = 0xd8;
      assert.throws(() => photos.save(big), /too large/);
    });
  });

  it("never overwrites an existing photo", async () => {
    await withHome(async (home, photos) => {
      const first = photos.save(jpeg);
      const second = photos.save(jpeg);
      const third = photos.save(jpeg);
      assert.notEqual(first, second);
      assert.notEqual(second, third);
      assert.match(second, /_1\.jpg$/);
      assert.match(third, /_2\.jpg$/);
      assert.equal(readdirSync(join(home, "Pictures")).length, 3);
      assert.deepEqual(readFileSync(join(home, first)), jpeg);
    });
  });

  it("lists the JPEGs and PNGs in Pictures, newest first, with their size and time", async () => {
    await withHome(async (home, photos) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      const older = join(folder, "older.jpg");
      writeFileSync(older, makeJpeg(64, 48));
      utimesSync(older, new Date(2019, 0, 1), new Date(2019, 0, 1));
      const named = join(folder, "IMG_20240102_030405.jpg");
      writeFileSync(named, makeJpeg(320, 240));
      utimesSync(named, new Date(2018, 0, 1), new Date(2018, 0, 1));
      const png = join(folder, "shot.PNG");
      writeFileSync(png, makePng(10, 20));
      utimesSync(png, new Date(2020, 0, 1), new Date(2020, 0, 1));
      writeFileSync(join(folder, "notes.txt"), "no");
      mkdirSync(join(folder, "nested.jpg"));
      const list = (await photos.photos());
      assert.deepEqual(list.map((photo) => photo.name), ["IMG_20240102_030405.jpg", "shot.PNG", "older.jpg"]);
      assert.equal(list[0].width, 320);
      assert.equal(list[0].height, 240);
      assert.equal(list[0].takenAt, new Date(2024, 0, 2, 3, 4, 5).getTime());
      assert.equal(list[0].camera, "");
      assert.equal(list[0].bytes, makeJpeg(320, 240).length);
      assert.equal(list[1].width, 10);
      assert.equal(list[1].height, 20);
      assert.equal(list[1].takenAt, new Date(2020, 0, 1).getTime());
      assert.equal(list[2].width, 64);
      assert.equal(list[2].height, 48);
      assert.equal(list[2].takenAt, new Date(2019, 0, 1).getTime());
    });
  });

  it("keeps the camera that took each photo", async () => {
    await withHome(async (_home, photos) => {
      photos.save(makeJpeg(64, 48), "Ultrawide · 8 MP");
      const list = (await photos.photos());
      assert.equal(list.length, 1);
      assert.equal(list[0].camera, "Ultrawide · 8 MP");
      assert.equal(String((await photoModel.get(list[0].name))?.["camera"]), "Ultrawide · 8 MP", "the label is kept in the photo's row");
      photos.save(makeJpeg(64, 48));
      assert.equal((await photos.photos()).find((photo) => photo.name !== list[0].name)?.camera, "");
    });
  });

  it("brings the old camera labels (photos.json) into the rows once, kept as photos.json.bak", async () => {
    await withHome(async (home, photos) => {
      mkdirSync(join(home, "Pictures"));
      writeFileSync(join(home, "Pictures", "old.jpg"), makeJpeg(4, 4));
      const indexFile = join(home, ".local/share/carlos/photos.json");
      mkdirSync(dirname(indexFile), { recursive: true });
      writeFileSync(indexFile, JSON.stringify({ "old.jpg": "Main · 13 MP" }));
      await photos.open();
      assert.equal((await photos.photos())[0]?.camera, "Main · 13 MP");
      assert.equal(existsSync(indexFile), false);
      assert.equal(existsSync(indexFile + ".bak"), true);
    });
  });

  it("refuses names that are not plain files in Pictures", async () => {
    await withHome(async (home, photos) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      writeFileSync(join(folder, "good.jpg"), makeJpeg(4, 4));
      writeFileSync(join(home, "x.jpg"), makeJpeg(4, 4));
      for (const name of ["../x.jpg", "a/b.jpg", ".hidden.jpg", "missing.jpg", "x.jpg ! filesink", "x\"y.jpg", "x\\y.jpg", "x\ny.jpg"]) {
        assert.throws(() => photos.deletePhoto(name), /photo/);
      }
      await assert.doesNotReject(() => photos.deletePhoto("good.jpg"));
    });
  });

  it("moves a photo to the Trash and writes its trashinfo", async () => {
    await withHome(async (home, photos) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      const path = join(folder, "photo.jpg");
      writeFileSync(path, makeJpeg(64, 48));
      mkdirSync(join(home, ".cache/carlos/thumbs/256"), { recursive: true });
      writeFileSync(join(home, ".cache/carlos/thumbs/256/photo.jpg-1.jpg"), makeJpeg(8, 8));
      mkdirSync(join(home, ".cache/carlos/thumbs/1600"), { recursive: true });
      writeFileSync(join(home, ".cache/carlos/thumbs/1600/photo.jpg-1.jpg"), makeJpeg(8, 8));

      const left = await photos.deletePhoto("photo.jpg");

      assert.deepEqual(left, []);
      assert.equal(existsSync(path), false);
      assert.deepEqual(readFileSync(join(home, ".local/share/Trash/files/photo.jpg")), makeJpeg(64, 48));
      const info = readFileSync(join(home, ".local/share/Trash/info/photo.jpg.trashinfo"), "utf8");
      assert.ok(info.startsWith("[Trash Info]\nPath=" + encodeURI(path) + "\nDeletionDate="));
      assert.match(info, /DeletionDate=\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\n$/);
      assert.equal(existsSync(join(home, ".cache/carlos/thumbs/256/photo.jpg-1.jpg")), false);
      assert.equal(existsSync(join(home, ".cache/carlos/thumbs/1600/photo.jpg-1.jpg")), false);
      assert.equal(await photoModel.exists({ id: "photo.jpg" }), false, "its row goes with it");

      // A name already in the Trash gets a number before its extension.
      writeFileSync(join(folder, "two.jpg"), makeJpeg(4, 4));
      writeFileSync(join(home, ".local/share/Trash/files/two.jpg"), makeJpeg(4, 4));
      await photos.deletePhoto("two.jpg");
      assert.equal(existsSync(join(home, ".local/share/Trash/files/two (2).jpg")), true);
      assert.equal(existsSync(join(home, ".local/share/Trash/info/two (2).jpg.trashinfo")), true);
    });
  });

  it("makes thumbnails through the runner, two at a time and cached", () => {
    withHome(async (home) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      const names = ["one.jpg", "two.jpg", "three.jpg", "four.jpg"];
      for (const name of names) writeFileSync(join(folder, name), makeJpeg(64, 48));
      const calls: string[][] = [];
      let active = 0;
      let most = 0;
      const run = async (command: string, args: string[]): Promise<RunResult> => {
        calls.push([command, ...args]);
        active++;
        most = Math.max(most, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        const output = [...args].reverse().find((arg) => arg.startsWith("location=") && arg.endsWith(".jpg\""));
        if (output !== undefined) writeFileSync(output.slice("location=\"".length, -1), makeJpeg(8, 8));
        active--;
        return new RunResult(0, "", "", false);
      };
      const photos = new Photos(home, { run });

      const thumbs = await photos.photoThumbs(names);

      assert.equal(thumbs.length, 4);
      for (const thumb of thumbs) {
        assert.ok(names.includes(thumb.name));
        assert.ok(thumb.data.startsWith("data:image/jpeg;base64,"));
      }
      assert.equal(most, 2);
      assert.ok(calls.some((args) => args.includes("video/x-raw,width=64,height=48") && args.includes("quality=80")));
      const first = calls.length;
      await photos.photoThumbs(names);
      assert.equal(calls.length, first);
      const mtime = statSync(join(folder, "one.jpg")).mtimeMs;
      assert.equal(existsSync(join(home, ".cache/carlos/thumbs/256/one.jpg-" + String(mtime) + ".jpg")), true);

      const view = await photos.photoView("one.jpg");
      assert.ok(view.startsWith("data:image/jpeg;base64,"));
      assert.ok(calls.some((args) => args.includes("quality=88")));
    });
  });

  it("makes a real thumbnail when gst-launch is there", { skip: !hasGst }, () => {
    withHome(async (home, photos) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      const source = join(folder, "real.jpg");
      const made = spawnSync("gst-launch-1.0", [
        "-q", "videotestsrc", "num-buffers=1", "!", "video/x-raw,width=64,height=48", "!", "jpegenc", "!", "filesink", "location=" + source,
      ]);
      assert.equal(made.status, 0);
      const thumbs = await photos.photoThumbs(["real.jpg"]);
      assert.equal(thumbs.length, 1);
      assert.ok(thumbs[0].data.startsWith("data:image/jpeg;base64,"));
      assert.ok(thumbs[0].data.length > 100);
    });
  });

  it("exposes the photos service", async () => {
    await withHome(async (home) => {
      const folder = join(home, "Pictures");
      mkdirSync(folder);
      writeFileSync(join(folder, "one.jpg"), makeJpeg(64, 48));
      const service = photosService(new Photos(home));
      assert.equal(service.name, "photos");
      assert.deepEqual(
        service.methods.map((entry) => entry.name),
        ["photos", "photoThumbs", "photoView", "deletePhoto"],
      );
      const list = (await service.methods[0]?.invoke(new Args([]))) as { name: string }[];
      assert.deepEqual(list.map((photo) => photo.name), ["one.jpg"]);
    });
  });
});
