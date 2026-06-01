/*
 * Copyright 2022 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {threads} from "wasm-feature-detect";

const maxIterations = 1000;

const canvas = /** @type {HTMLCanvasElement} */ (
    document.getElementById("canvas")
);
const {width, height} = canvas;
const ctx = canvas.getContext("2d");
const timeOutput = /** @type {HTMLOutputElement} */ (
    document.getElementById("time")
);

function setupBtn(id, {generate}) {
    // Assign onclick handler + enable the button.
    Object.assign(document.getElementById(id), {
        async onclick() {
            const start = performance.now();
            const rawImageData = generate(width, height, maxIterations);
            const time = performance.now() - start;

            timeOutput.value = `${time.toFixed(2)} ms`;
            const imgData = new ImageData(rawImageData, width, height);
            ctx.putImageData(imgData, 0, 0);
        },
        disabled: false,
    });
}

function fileChange(id, {
    compute_md5,
    compute_large_data_parallel,
    compute_large_file_md5_simple,
    compute_entire_buffer_md5,
    compute_hybrid_md5_parallel,
    compute_multiple_chunks_md5_parallel,
    compute_multiple_chunks_md5_parallel_safe,
    MemoryMappedProcessor,
    DirectMemoryProcessor
}) {
    Object.assign(document.getElementById(id), {
        async onchange(e) {
            const file = e.target.files[0];
            if (file) {
                try {
                    console.time("开始分片")
                    const batchSize = 10, chunkSize = batchSize * 1024 * 1024;
                    const arrayBuffer = await file.arrayBuffer();
                    // const sab = new SharedArrayBuffer(arrayBuffer.byteLength);
                    const uint8Array = new Uint8Array(arrayBuffer);
                    // 方法一: 
                    const results = await compute_large_data_parallel(uint8Array, chunkSize);
                    // // 方法二: 流式处理,问题在于大文件处理太慢了
                    // const computer = compute_large_file_md5_simple();
                    // const reader = file.stream().getReader();
                    // console.log(reader)
                    // while (true) {
                    //   const { done, value } = await reader.read();
                    //   console.log(value)
                    //   if (done) break;
                    //   computer.update(value);
                    // }
                    // const results = computer.finalize();
                    // // 方法三:
                    // const results = await compute_entire_buffer_md5(sab, chunkSize);

                    // // 方法四: 此方法目前是最好的 在内存限制的情况下依旧可以正常计算
                    // const totalChunks = Math.ceil(file.size / chunkSize);
                    // const results = [];
                    //
                    // for (let batchStart = 0; batchStart < totalChunks; batchStart += batchSize) {
                    //   const batchEnd = Math.min(batchStart + batchSize, totalChunks);
                    //   const chunks = [];
                    //
                    //   // 读取当前批次的所有块
                    //   for (let i = batchStart; i < batchEnd; i++) {
                    //     const start = i * chunkSize;
                    //     const end = Math.min(start + chunkSize, file.size);
                    //     const chunk = file.slice(start, end);
                    //     const arrayBuffer = await chunk.arrayBuffer();
                    //     chunks.push(new Uint8Array(arrayBuffer));
                    //   }
                    //
                    //   // 调用Rust并行计算当前批次的所有块
                    //   const batchResults = await compute_multiple_chunks_md5_parallel(chunks);
                    //   results.push(...batchResults);
                    //
                    //   // 更新进度
                    //   console.log(`Processed ${batchEnd} / ${totalChunks} chunks`);
                    // }
                    // // 方法五: 和方法三一样的问题
                    // const processor = new MemoryMappedProcessor();
                    // const totalChunks = Math.ceil(file.size / chunkSize);
                    //
                    // console.log(`文件将被分成 ${totalChunks} 个块`);
                    //
                    // // 创建所有加载任务的 Promise
                    // const loadPromises = [];
                    // for (let i = 0; i < totalChunks; i++) {
                    //   const start = i * chunkSize;
                    //   const end = Math.min(start + chunkSize, file.size);
                    //
                    //   const loadPromise = (async () => {
                    //     const chunk = file.slice(start, end);
                    //     const arrayBuffer = await chunk.arrayBuffer();
                    //     const uint8Array = new Uint8Array(arrayBuffer);
                    //     return { index: i, data: uint8Array };
                    //   })();
                    //
                    //   loadPromises.push(loadPromise);
                    // }
                    //
                    // // 并行加载所有块
                    // console.log('开始并行加载所有数据块...');
                    // const chunks = await Promise.all(loadPromises);
                    //
                    // // 按顺序添加到处理器（保持顺序）
                    // chunks.sort((a, b) => a.index - b.index);
                    // chunks.forEach(chunk => {
                    //   processor.add_chunk(chunk.data);
                    // });
                    //
                    // // 批量处理
                    // console.log('开始并行计算 MD5...');
                    // const results = processor.process_parallel(1024 * 1024);
                    // // 方法六:
                    // const processor = new DirectMemoryProcessor();
                    // const totalChunks = Math.ceil(file.size / chunkSize);
                    //
                    // // 批量加载所有块
                    // const chunks = [];
                    // for (let i = 0; i < totalChunks; i++) {
                    //     const start = i * chunkSize;
                    //     const end = Math.min(start + chunkSize, file.size);
                    //     const chunk = file.slice(start, end);
                    //     const arrayBuffer = await chunk.arrayBuffer();
                    //     chunks.push(new Uint8Array(arrayBuffer));
                    // }
                    //
                    // // 一次性传递所有块
                    // processor.add_chunk_batch(chunks);
                    //
                    // // 批量处理
                    // processor.process_all(1024 * 1024);

                    console.log(`生成 ${results.length} 个 MD5 哈希值`);
                    console.log('MD5 结果:', results);
                    console.timeEnd("开始分片")
                } catch (error) {
                    console.error('转换失败', error);
                }
            }
        },
        disabled: false,
    });
}

(async function initSingleThread() {
    // const singleThread = await import("./pkg/hash_rayon_rs.js");
    // await singleThread.default();
    // console.log(singleThread);
    // setupBtn("singleThread", singleThread);
    // fileChange("fileSingle", singleThread);
})();

(async function initMultiThread() {
    if (!(await threads())) return;
    const multiThread = await import("./pkg-parallel/hash_rayon_rs.js");
    await multiThread.default();
    await multiThread.initThreadPool(navigator.hardwareConcurrency);
    console.log(multiThread);
    setupBtn("multiThread", multiThread);
    fileChange("fileThread", multiThread);
})();
// 检查 SharedArrayBuffer 是否存在
if (typeof SharedArrayBuffer !== 'undefined') {
    console.log('SharedArrayBuffer 可用');
} else {
    console.log('SharedArrayBuffer 不可用');
}

// 检查跨域隔离状态
if (self.crossOriginIsolated) {
    console.log('页面处于跨域隔离状态，可以使用 SharedArrayBuffer');
} else {
    console.log('页面未跨域隔离，SharedArrayBuffer 不可用');
}