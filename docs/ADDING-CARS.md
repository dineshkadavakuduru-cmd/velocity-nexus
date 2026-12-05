# Adding cars

The root `models.json` maps each fictional car ID to its GLB and attribution. Garage, showroom, and race use the same manifest. Keep the existing IDs and replace the entry for the car you want to update.

## Prepare the GLB

- Export glTF 2.0 as a binary `.glb`, with textures embedded. Drop the prepared file into `public/models/raw/`.
- Use **Y up, front toward +Z, axle along local X**. Apply object transforms and center the vehicle left-to-right. Put the wheel pivots at their hubs. The game turns the imported front to −Z, normalizes overall length to 4.05 m, and aligns the bottom to the road.
- Keep four separate, unskinned, single-primitive mesh nodes in the default scene. Name them exactly `wheel-front-left`, `wheel-front-right`, `wheel-back-left` and `wheel-back-right`. Keep them as leaf nodes. Reused wheel geometry is fine. The game steers the front nodes and spins all four.
- Keep the chassis separate from the wheels. Check the silhouette, paint and wheel motion in Garage and in a solo race. The import leaves the driving collision body in place.
- Use geometry and image formats supported by the app's GLTFLoader. Keep Draco, Meshopt and KTX2 compression off for this workflow. Aim well below **3,000,000 bytes** per delivered GLB.

Keep the source export outside the public directory. Optimize to the file the game will serve.

```powershell
New-Item -ItemType Directory -Force public/models/raw
npx --yes --package=@gltf-transform/cli gltf-transform optimize "C:/path/to/source.glb" "public/models/raw/phantom-gt.glb" --compress false --flatten false --join false --instance false --texture-compress webp --texture-size 1024
```

The GLB still needs the four named wheel nodes after optimization. Use the CLI's `inspect` command or reopen the exported file in your model editor to inspect the result. [glTF Transform CLI](https://gltf-transform.dev/cli)

## Set the attribution

Edit the existing entry in `models.json`. Use the creator's actual name and an HTTP or HTTPS link to the original asset and license listing.

```json
{
  "phantom-gt": {
    "file": "/models/raw/phantom-gt.glb",
    "author": "Actual Creator Name",
    "source": "https://example.com/original-asset-page",
    "license": "CC-BY-4.0"
  }
}
```

Accept **CC0 or CC BY only**. Record `CC0-1.0` or the exact supported version of `CC-BY-1.0`, `CC-BY-2.0`, `CC-BY-2.5`, `CC-BY-3.0` or `CC-BY-4.0`. NC, ND, SA and unknown terms fail validation. Check rights for included textures and branding separately. Keep the original license notice and record any extra attribution language the creator requires. [Creative Commons licenses](https://creativecommons.org/share-your-work/cclicenses/)

Run `npm run models:check` before committing. It checks metadata, the allowlisted license, the on-disk GLB, the 3 MB cap and the four mesh nodes. GitHub CI runs the same command. After a rebuild, `/credits` reads the updated author, source and license from the manifest. The in-game names stay fictional.
