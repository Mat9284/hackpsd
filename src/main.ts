import { promises as fs } from 'fs';
import * as fsSync from 'fs';
import { readPsd, writePsd, Psd, Layer, BlendMode, initializeCanvas } from 'ag-psd';
import * as path from 'path';
import * as os from 'os';
import { createCanvas, loadImage, Canvas } from 'canvas';
import gm from 'gm';
import type { Readable } from 'stream';

const magick = gm.subClass({ imageMagick: '7+' });

// Initialize canvas with proper canvas creation function
initializeCanvas((w: number, h: number) => {
    return createCanvas(w, h) as unknown as HTMLCanvasElement;
});

interface LinkedFile {
    id: string;
    name?: string;
    type?: string;
    data?: Uint8Array;
}

interface SmartObjectLayer extends Layer {
    type?: string;
    file?: string;
    name?: string;
    width?: number;
    height?: number;
    placedLayer?: any;
    top?: number;
    left?: number;
    bottom?: number;
    right?: number;
    blendMode?: BlendMode;
    opacity?: number;
    mask?: any;
    vectorMask?: any;
    effects?: any;
    clipping?: boolean;
    hidden?: boolean;
}

function isSmartObject(layer: SmartObjectLayer): boolean {
    return layer.type === 'smartObject' || layer.placedLayer != null;
}

function findInputLayerAndItsSmartObjects(layers: SmartObjectLayer[] | undefined): SmartObjectLayer[] {
    if (!layers) return [];
    
    for (const layer of layers) {
        if (layer.name === 'INPUT'|| layer.name === 'Change Poster') {
            return [layer];
        }
        // Recursively search in children
        if (layer.children && layer.children.length > 0) {
            const found = findInputLayerAndItsSmartObjects(layer.children as SmartObjectLayer[]);
            if (found.length > 0) return found;
        }
    }
    
    return [];
}

export function printDetailedLayerInfo(layer: SmartObjectLayer) {
    console.error('\nDetailed Layer Information:');
    console.error('Basic Properties:');
    console.error('- Name:', layer.name || 'Unnamed');
    console.error('- Position:', `top: ${layer.top}, left: ${layer.left}, bottom: ${layer.bottom}, right: ${layer.right}`);
    console.error('- Dimensions:', `${layer.width}x${layer.height}`);
    console.error('- Blend Mode:', layer.blendMode);
    console.error('- Opacity:', layer.opacity);
    console.error('- Is Hidden:', layer.hidden);
    console.error('- Is Clipping Mask:', layer.clipping);

    if (layer.mask) {
        console.error('\nMask Information:');
        console.error(JSON.stringify(layer.mask, null, 2));
    }

    if (layer.vectorMask) {
        console.error('\nVector Mask Information:');
        console.error(JSON.stringify(layer.vectorMask, null, 2));
    }

    if (layer.effects) {
        console.error('\nLayer Effects:');
        console.error(JSON.stringify(layer.effects, null, 2));
    }

    if (layer.placedLayer) {
        console.error('\nSmart Object Information:');
        const pl = layer.placedLayer;
        console.error('- ID:', pl.id);
        console.error('- Placed ID:', pl.placed);
        console.error('- Type:', pl.type);
        console.error('- Dimensions:', `${pl.width}x${pl.height}`);
        console.error('- Resolution:', `${pl.resolution.value} ${pl.resolution.units}`);
        
        if (pl.transform) {
            console.error('\nTransform Matrix:');
            console.error('- Raw Values:', pl.transform);
            // Calculate scale and rotation if needed
            const scaleX = Math.sqrt(pl.transform[0] * pl.transform[0] + pl.transform[1] * pl.transform[1]);
            const scaleY = Math.sqrt(pl.transform[2] * pl.transform[2] + pl.transform[3] * pl.transform[3]);
            console.error('- Approximate Scale:', `X: ${scaleX.toFixed(2)}%, Y: ${scaleY.toFixed(2)}%`);
        }

        if (pl.nonAffineTransform) {
            console.error('\nNon-Affine Transform:');
            console.error(pl.nonAffineTransform);
        }

        if (pl.warp) {
            console.error('\nWarp Information:');
            console.error('- Style:', pl.warp.style);
            console.error('- Value:', pl.warp.value);
            console.error('- Perspective:', pl.warp.perspective);
            console.error('- Bounds:', JSON.stringify(pl.warp.bounds, null, 2));
        }
    }
}

async function extractLinkedFiles(psd: Psd & { linkedFiles?: LinkedFile[] }) {
    if (!psd.linkedFiles || psd.linkedFiles.length === 0) {
        console.error('No linked files found in the PSD');
        return;
    }

    console.error(`\nFound ${psd.linkedFiles.length} linked files in PSD:`);
    
    // Create a directory for the extracted files if it doesn't exist
    const extractDir = 'extracted_files';
    try {
        await fs.mkdir(extractDir, { recursive: true });
    } catch (err) {
        console.error('Directory already exists');
    }

    // Extract each linked file
    for (const file of psd.linkedFiles) {
        console.error(`\nProcessing linked file:`);
        console.error('- ID:', file.id);
        console.error('- Name:', file.name);
        console.error('- Type:', file.type);
        console.error('- Has Data:', file.data ? 'Yes' : 'No');

        if (file.data) {
            // Create a safe filename from the original name or ID
            let filename = file.name ? 
                file.name.replace(/[^a-z0-9.-]/gi, '_') : 
                file.id.replace(/[^a-z0-9.-]/gi, '_');

            // Ensure we have the correct extension
            let extension = path.extname(filename);
            if (!extension) {
                if (file.type === 'png') {
                    extension = '.png';
                } else if (file.type === 'jpeg' || file.type === 'jpg') {
                    extension = '.jpg';
                } else if (file.type === '8BPB' || file.type === '8BPS') {
                    extension = '.psb';
                } else {
                    extension = '.raw';
                }
                filename = filename + extension;
            }

            const outputPath = path.join(extractDir, filename);
            await fs.writeFile(outputPath, file.data);
            console.error('Saved file to:', outputPath);
        }
    }
}

async function analyzePsbFile(filePath: string) {
    try {
        console.error(`\nAnalyzing PSB file: ${filePath}`);
        const psbBuffer = await fs.readFile(filePath);
        
        // Try to read it as a PSD/PSB file
        const psb = readPsd(psbBuffer, {
            skipLayerImageData: true,
            skipCompositeImageData: true,
            skipThumbnail: true,
            logMissingFeatures: true,
            useImageData: true
        });

        console.error('\nPSB File Information:');
        console.error('- Dimensions:', `${psb.width}x${psb.height}`);
        console.error('- Number of layers:', psb.children?.length ?? 0);
        console.error('- Color Mode:', psb.colorMode);
        console.error('- Bit Depth:', psb.bitsPerChannel);
        
        if (psb.children && psb.children.length > 0) {
            console.error('\nLayer Structure:');
            psb.children.forEach((layer: any, index: number) => {
                console.error(`\nLayer ${index + 1}:`);
                console.error('- Name:', layer.name || 'Unnamed');
                console.error('- Type:', layer.type || 'normal');
                console.error('- Blend Mode:', layer.blendMode);
                console.error('- Opacity:', layer.opacity);
                console.error('- Visible:', !layer.hidden);
                if (layer.width && layer.height) {
                    console.error('- Dimensions:', `${layer.width}x${layer.height}`);
                }
                if (layer.mask) {
                    console.error('- Has Layer Mask: Yes');
                }
                if (layer.vectorMask) {
                    console.error('- Has Vector Mask: Yes');
                }
                if (layer.effects) {
                    console.error('- Has Layer Effects: Yes');
                    console.error('  Effects:', Object.keys(layer.effects).join(', '));
                }
                if (layer.adjustments) {
                    console.error('- Has Adjustments: Yes');
                    console.error('  Adjustments:', Object.keys(layer.adjustments).join(', '));
                }
            });
        }

        if (psb.linkedFiles && psb.linkedFiles.length > 0) {
            console.error('\nLinked Files:');
            // Create a subdirectory for files extracted from this PSB
            const psbName = path.basename(filePath, '.psb');
            const extractDir = path.join('extracted_files', psbName + '_contents');
            try {
                await fs.mkdir(extractDir, { recursive: true });
            } catch (err) {
                console.error('Directory already exists');
            }

            for (const file of psb.linkedFiles) {
                console.error(`\nLinked File:`);
                console.error('- ID:', file.id);
                console.error('- Name:', file.name);
                console.error('- Type:', file.type);
                console.error('- Has Data:', file.data ? 'Yes' : 'No');

                if (file.data) {
                    // Create a safe filename
                    let filename = file.name ? 
                        file.name.replace(/[^a-z0-9.-]/gi, '_') : 
                        file.id.replace(/[^a-z0-9.-]/gi, '_');

                    // Ensure correct extension
                    let extension = path.extname(filename);
                    if (!extension) {
                        if (file.type === 'JPEG') {
                            extension = '.jpg';
                        } else if (file.type === 'png') {
                            extension = '.png';
                        } else {
                            extension = '.raw';
                        }
                        filename = filename + extension;
                    }

                    const outputPath = path.join(extractDir, filename);
                    await fs.writeFile(outputPath, file.data);
                    console.error('Saved embedded file to:', outputPath);
                }
            }
        }

    } catch (error) {
        console.error('Error analyzing PSB file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
        }
    }
}

async function createNewPsbWithImage(templatePsbPath: string, newImagePath: string, outputPath: string) {
    try {
        console.error('\nCreating new PSB file...');
        console.error('Template PSB:', templatePsbPath);
        console.error('New Image:', newImagePath);
        
        // Read the template PSB
        const psbBuffer = await fs.readFile(templatePsbPath);
        const templatePsb = readPsd(psbBuffer, {
            skipLayerImageData: false,  // We need layer image data
            skipCompositeImageData: false,
            skipThumbnail: false,
        });

        // Read and process the new image
        const newImageBuffer = await fs.readFile(newImagePath);
        const newImage = await loadImage(newImagePath) as unknown as HTMLImageElement;
        
        // Create a canvas with the image dimensions
        const newCanvas = createCanvas(templatePsb.width, templatePsb.height) as unknown as HTMLCanvasElement;
        const ctx = newCanvas.getContext('2d')!;  // We know this won't be null
        ctx.drawImage(newImage, 0, 0, templatePsb.width, templatePsb.height);

        // Create a composite canvas for the entire PSB
        const compositeCanvas = createCanvas(templatePsb.width, templatePsb.height) as unknown as HTMLCanvasElement;
        const compositeCtx = compositeCanvas.getContext('2d')!;  // We know this won't be null
        
        // Create a new linked file entry
        if (templatePsb.linkedFiles && templatePsb.linkedFiles.length > 0) {
            const originalLinkedFile = templatePsb.linkedFiles[0];
            
            // Update the linked file with new data
            templatePsb.linkedFiles = [{
                ...originalLinkedFile,
                name: path.basename(newImagePath),
                type: path.extname(newImagePath).toLowerCase() === '.png' ? 'png' : 'JPEG',
                data: newImageBuffer,
                id: originalLinkedFile.id,
            }];

            console.error('\nUpdated linked file:');
            console.error('- Original name:', originalLinkedFile.name);
            console.error('- New name:', templatePsb.linkedFiles[0].name);
            console.error('- New type:', templatePsb.linkedFiles[0].type);
            console.error('- ID:', templatePsb.linkedFiles[0].id);
        }

        // // Update layer data
        // if (templatePsb.children && templatePsb.children.length > 0) {
        //     // Process each layer
        //     for (const layer of templatePsb.children) {
        //         // Draw this layer onto the composite canvas
        //         console.error(layer);
        //         if(layer.name === 'not now of course') {
        //             layer.canvas = newCanvas;
        //             compositeCtx.drawImage(newImage, 0, 0, templatePsb.width, templatePsb.height);
        //         } else {
        //             if(layer.canvas) {
        //                 if (layer.left != null && layer.top != null) {
        //                     compositeCtx.drawImage(layer.canvas, layer.left, layer.top);
        //                 } else {
        //                     compositeCtx.drawImage(layer.canvas, 0, 0);
        //                 }
        //             }
        //         }
        //     }
        // }

        // Update the PSB's composite image data
        templatePsb.canvas = compositeCanvas;

        // Write the new PSB file
        console.error('\nWriting new PSB file...');
        const psbData = writePsd(templatePsb, {
            generateThumbnail: true,
            noBackground: true,
            invalidateTextLayers: true,
            psb: true,  // Ensure we're writing in PSB format
        });
        await fs.writeFile(outputPath, Buffer.from(psbData));
        
        console.error('Successfully created new PSB file:', outputPath);

    } catch (error) {
        console.error('Error creating new PSB file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
    }
}

async function downloadImage(url: string): Promise<string> {
    const tempDir = fsSync.mkdtempSync(path.join(os.tmpdir(), 'hackpsd-'));
    const timestamp = Date.now();
    const extension = url.toLowerCase().endsWith('.png') ? '.png' : '.jpg';
    const tempPath = path.join(tempDir, `${timestamp}${extension}`);
    
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to download image: ${response.statusText}`);
    }
    
    const buffer = await response.arrayBuffer();
    await fs.writeFile(tempPath, Buffer.from(buffer));
    return tempPath;
}

export async function createNewPngWithUpdatedImage(originalPsdPath: string, newImagePath: string, outputPngPath: string) {
    try {
        // If newImagePath is a URL, download it first
        const isUrl = newImagePath.startsWith('http://') || newImagePath.startsWith('https://');
        const actualImagePath = isUrl ? await downloadImage(newImagePath) : newImagePath;

        // Read the original PSD
        const psdBuffer = await fs.readFile(originalPsdPath);
        const psd = readPsd(psdBuffer, {
            skipLayerImageData: false,
            skipCompositeImageData: false,
            skipThumbnail: true,
        });

         // Get a composite canvas for the entire PSD
        const compositeCanvas = psd.canvas;
        if(!compositeCanvas) {
            throw new Error("missing composite image data");
        }
        const compositeCtx = compositeCanvas.getContext('2d')!;  // We know this won't be null
        
        let inputLayerFound = false;

        if (psd.children) {
            
            const drawLayer = async (layer: Layer, compositeCtx: CanvasRenderingContext2D) => {
                inputLayerFound = true;
                if(!layer.placedLayer) {
                    console.error('no placedLayer', layer.name);
                    return;
                }
                if (layer.placedLayer && layer.placedLayer.transform) {
                    console.error('drawing placed layer');
                    // drawPlacedLayerAffine(compositeCtx, layer as SmartObjectLayer);
                    await performNonAffineTransform(psd, layer, {
                        inputImagePath: actualImagePath,
                        outputPath: outputPngPath,
                        borderWidth: 90,
                        borderHeight: 90
                    });
                }
            }
            
            // Process each layer
            for (const layer of psd.children) {
                // Draw this layer onto the composite canvas
                if(layer.name === 'INPUT' || layer.name?.toLowerCase() === 'change poster') {
                    console.error('got layer', layer.name);
                    // read in the new image here
                    if(!layer.placedLayer && layer.children) {
                        console.error('looking for children', layer.children);
                        for (const child of layer.children) {
                            if (child.placedLayer) {
                                await drawLayer(child, compositeCtx);
                            }
                        }
                    }
                    else {
                        console.error('drawing layer', layer.name);
                        // const newCanvas = new Canvas(layer.canvas.width, layer.canvas.height);
                        // const newContext = newCanvas.getContext("2d");
                        // const image = await loadImage(actualImagePath);
                        // newContext.drawImage(image, 0, 0, layer.canvas.width, layer.canvas.height);
                        // layer.canvas = newCanvas as unknown as HTMLCanvasElement;
                        await drawLayer(layer, compositeCtx);
                    }
                } else {
                    console.error('skipping layer', layer.name);
                }
            }
        }
        if (!inputLayerFound) {
            throw new Error("No suitable input layer found in the PSD frame");
        }

        // write the canvas to png
        // const out = fsSync.createWriteStream(outputPngPath.replace('.png', '-old.png'));
        // const stream = (compositeCanvas as unknown as { createPNGStream: () => ReadableStream; }).createPNGStream();
        // await pipeline(stream, out, () => {
        //     console.error('The PNG file was created.');
        // });
        

        // // now we're going to read in the new psd file and remove the composite image data
        // const psdBuffer2 = await fs.readFile(outputPath);
        // const psd2 = readPsd(psdBuffer2, {
        //     skipCompositeImageData: true,
        //     skipLayerImageData: false,
        //     skipLinkedFilesData: false,
        //     skipThumbnail: true,
        //     useImageData: true,
        // });
        // const psdData2 = writePsd(psd2, {
        //     generateThumbnail: false,
        //     noBackground: true,
        //     invalidateTextLayers: true,
        //     psb: false,
        // });
        // await fs.writeFile(outputPath, Buffer.from(psdData2));

    } catch (error) {
        console.error('Error creating new PSD file:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
        throw error;
    }
}



async function main(frameId: number=1, replacementImagePath: string="/Users/andy/repos/hackpsd/inputs/defender.png", outputImagePath: string="/Users/andy/repos/hackpsd/outputs") {
    try {
        console.error('\n=== Creating New PNG with Updated Image ===');
        await createNewPngWithUpdatedImage(
            `frames/${frameId}.psd`,
            replacementImagePath,
            `${outputImagePath}/${Date.now()}.png`
        );

    } catch (error) {
        console.error('Error processing files:', error);
        if (error instanceof Error) {
            console.error('Error details:', error.message);
            console.error('Stack trace:', error.stack);
        }
    }
}

// function drawPlacedLayerAffine(ctx: CanvasRenderingContext2D, layer: SmartObjectLayer) {
//     // The corners from the layer.placedLayer.transform:
//     // [x0, y0, x1, y1, x2, y2, x3, y3]
//     const t = layer.placedLayer.transform;
    
//     if (!layer.canvas) {
//         console.error('No canvas available for layer:', layer.name);
//         return;
//     }
    
//     // The dimension of the actual layer.canvas in memory:
//     const sourceWidth = layer.canvas.width;
//     const sourceHeight = layer.canvas.height;

//     // In your data, these corners are axis aligned:
//     // top-left: t[0], t[1]
//     // top-right: t[2], t[3]
//     // bottom-left: t[6], t[7]
//     // We assume no rotation or skew. Let's confirm:
//     // If the top Y is the same across (t[1] == t[3]),
//     // and the left X is the same across (t[0] == t[6]),
//     // this means purely axis aligned.

//     const finalLeft   = t[0]; // x0
//     const finalTop    = t[1]; // y0
//     const finalRight  = t[2]; // x1
//     const finalBottom = t[7]; // y3

//     const finalWidth  = finalRight - finalLeft;
//     const finalHeight = finalBottom - finalTop;

//     // If finalWidth < 0 or finalHeight < 0, handle flipping, but let's assume positive.

//     const scaleX = finalWidth / sourceWidth;
//     const scaleY = finalHeight / sourceHeight;

//     ctx.save();
//     // Move the origin to the top-left corner in final space
//     ctx.translate(finalLeft, finalTop);
//     // Scale so that the layer.canvas fits exactly in the bounding box
//     ctx.scale(scaleX, scaleY);

//     // Now draw at (0, 0) in *source* coordinates
//     ctx.drawImage(layer.canvas, 0, 0);

//     ctx.restore();
// }


async function performNonAffineTransform(psd: Psd, layer: SmartObjectLayer, {inputImagePath, outputPath, borderWidth, borderHeight}: {inputImagePath: string, outputPath: string, borderWidth: number, borderHeight: number}) {
    
    // Create a temporary directory inside the system temp directory
    const tempDir = fsSync.mkdtempSync(path.join(os.tmpdir(), 'hackpsd-'));
    const timestamp = Date.now();
    const backgroundPath = path.join(tempDir, `${timestamp}-background.png`);
    const foregroundPath = path.join(tempDir, `${timestamp}-foreground.png`);
    
    // draw the canvas to a new png file with psd dimensions
    const canvas = psd.canvas;
    if(!canvas) {
        throw new Error("canvas is null");
    }
    const stream = (psd.canvas as unknown as { createPNGStream: () => Readable }).createPNGStream();
    await new Promise<void>((resolve, reject) => {
        const writeStream = fsSync.createWriteStream(backgroundPath);
        stream.pipe(writeStream);
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
    });

    // size the background just to be sure
    // magick convert \
    //   frames/2.png -resize 2000x1600\! \
    //   canvas.png
    await new Promise((resolve, reject) => {
        magick(backgroundPath).resize(psd.width, psd.height).write(backgroundPath, (err) => {
            if (err) {
                reject(err);
            } else {
                resolve(null);
            }
        });
    });
    console.error('background resized');

    // now apply the border and resize the poster input to the foreground dimensions
    // magick convert \
    //   dist/g2.png \
    //   -bordercolor none -border 90x90 \
    //   -resize 736x1104\! \
    //   resized.png
    console.error(layer.placedLayer.width!, layer.placedLayer.height!);
    await new Promise((resolve, reject) => {
        magick(inputImagePath)
            .borderColor('none')
            .border(borderWidth, borderHeight)  // Then add border after resize
            .resize(layer.placedLayer.width!, layer.placedLayer.height!, '!')  // First resize to full dimensions
            .write(foregroundPath.replace('.png', '-resized.png'), (err) => {
            if (err) {
                reject(err);
            } else {
                resolve(null);
            }
        });
    });
    console.error('foreground resized');

    // now expand the foreground to size match the background
    // magick -size 2000x1600 canvas:none \
    // \( resized.png -virtual-pixel transparent \) \
    // -compose over -composite  base.png
    await new Promise((resolve, reject) => {
        magick(psd.width, psd.height, 'none')
            .in('(', foregroundPath.replace('.png', '-resized.png'), '-virtual-pixel', 'transparent', ')')
            .in('-compose', 'over', '-composite')
            .write(foregroundPath.replace('.png', '-expanded.png'), (err) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(null);
                }
            });
    });
    console.error('foreground expanded');

    const t = layer.placedLayer.nonAffineTransform;
    // now we need to apply the transform to the foreground
    // magick -size 2000x1600 canvas:none \
    //   \( resized.png -virtual-pixel transparent \) \
    //   -distort Perspective \
    //   "0,0         715.3297,218.5595 \
    //     736,0       1447.8213,195.4867 \
    //     736,1104    1420.6445,1389.0474 \
    //     0,1104      682.1693,1319.0134" \
    //   poster-layer.png
    const distortMatrix = `
    0,0 ${t[0]},${t[1]}
    ${layer.placedLayer.width},0 ${t[2]},${t[3]}
    ${layer.placedLayer.width},${layer.placedLayer.height} ${t[4]},${t[5]}
    0,${layer.placedLayer.height} ${t[6]},${t[7]}
    `
    console.error(distortMatrix);
    await new Promise((resolve, reject) => {
        magick(foregroundPath.replace('.png', '-expanded.png'))
        .in('-virtual-pixel', 'transparent')
        .in('-distort', 'Perspective')
        .in(distortMatrix)
            .write(foregroundPath, (err) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(null);
                }
            });
    });
    console.error('foreground distorted');

    // Composite the foreground onto the background
    await new Promise((resolve, reject) => {
        magick(backgroundPath)
            .gravity('northwest')     // specify gravity
            .compose('Over')          // specify composition mode
            .composite(foregroundPath) // attach the foreground image to composite
        .write(outputPath, (err) => {
            if (err) {
                reject(err);
            } else {
                resolve(null);
            }
        });
    });
    console.error('composite complete', outputPath);
}
// main().catch(console.error);

