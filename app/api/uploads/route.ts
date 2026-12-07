import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const allowedImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);
const allowedFolders = new Set(["why-choose-us", "facilities", "stories", "news", "admissions", "gallery", "contact", "banners", "about", "academics"]);

function requiredEnvironmentVariable(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function s3Client() {
  return new S3Client({ region: requiredEnvironmentVariable("AWS_REGION") });
}

export async function GET(request: Request) {
  try {
    const key = new URL(request.url).searchParams.get("key") ?? "";

    const folder = key.split("/")[1] ?? "";
    if (!key.startsWith("cms/") || !allowedFolders.has(folder) || key.includes("..")) {
      return Response.json({ error: "Invalid image key." }, { status: 400 });
    }

    const object = await s3Client().send(new GetObjectCommand({
      Bucket: requiredEnvironmentVariable("AWS_S3_BUCKET"),
      Key: key,
    }));

    if (!object.Body) {
      return Response.json({ error: "Image not found." }, { status: 404 });
    }

    const body = Buffer.from(await object.Body.transformToByteArray());
    return new Response(body, {
      headers: {
        "Content-Type": object.ContentType ?? "application/octet-stream",
        "Cache-Control": object.CacheControl ?? "public, max-age=31536000, immutable",
        "Content-Length": String(body.byteLength),
      },
    });
  } catch (error) {
    console.error("S3 image read failed", error);
    return Response.json({ error: "Unable to load the image." }, { status: 404 });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const image = formData.get("image");
    const requestedFolder = formData.get("folder");
    const folder = typeof requestedFolder === "string" && allowedFolders.has(requestedFolder)
      ? requestedFolder
      : "why-choose-us";

    if (!(image instanceof File)) {
      return Response.json({ error: "Choose an image to upload." }, { status: 400 });
    }

    const extension = allowedImageTypes.get(image.type);
    if (!extension) {
      return Response.json({ error: "Only PNG, JPG, and WebP images are supported." }, { status: 400 });
    }

    if (image.size < 1 || image.size > 5_000_000) {
      return Response.json({ error: "The image must be smaller than 5 MB." }, { status: 400 });
    }

    const region = requiredEnvironmentVariable("AWS_REGION");
    const bucket = requiredEnvironmentVariable("AWS_S3_BUCKET");
    const key = `cms/${folder}/${crypto.randomUUID()}.${extension}`;
    const client = s3Client();

    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: Buffer.from(await image.arrayBuffer()),
      ContentType: image.type,
      CacheControl: "public, max-age=31536000, immutable",
    }));

    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    const url = `https://${bucket}.s3.${region}.amazonaws.com/${encodedKey}`;

    return Response.json({ url, key }, { status: 201 });
  } catch (error) {
    console.error("S3 image upload failed", error);

    if (error instanceof Error && error.name === "InvalidAccessKeyId") {
      return Response.json(
        { error: "The configured AWS access key is invalid or inactive. Update the server credentials and restart Next.js." },
        { status: 503 },
      );
    }

    if (error instanceof Error && error.name === "SignatureDoesNotMatch") {
      return Response.json(
        { error: "The configured AWS secret access key is incorrect." },
        { status: 503 },
      );
    }

    if (error instanceof Error && error.name === "AccessDenied") {
      return Response.json(
        { error: "The AWS user does not have permission to upload to this S3 bucket." },
        { status: 403 },
      );
    }

    return Response.json({ error: "Unable to upload the image." }, { status: 500 });
  }
}
