mod memory_pool;
mod hash;
mod graph;

use hex::ToHex;
use js_sys::{Array, Uint8Array};
use md5::{Digest, Md5};
use rand::Rng;
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use wasm_bindgen::{prelude::*};

#[cfg(feature = "parallel")]
pub use wasm_bindgen_rayon::init_thread_pool;



// 一个简单的异或加密示例，也可用 Rayon 并行化处理大量数据
#[wasm_bindgen]
pub fn xor_encrypt(data: &[u8], key: u8) -> Vec<u8> {
    data.par_iter() // 并行处理字节数组
        .map(|byte| byte ^ key)
        .collect()
}


#[wasm_bindgen]
pub struct SmartBatchProcessor {
    memory_limit: usize,  // 内存限制（字节）
    optimal_batch_size: usize, // 优化的批次大小
}

#[wasm_bindgen]
impl SmartBatchProcessor {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        // 默认内存限制为 512MB，可根据需要调整
        let memory_limit = 512 * 1024 * 1024;

        Self {
            memory_limit,
            optimal_batch_size: 0,
        }
    }

    // 设置自定义内存限制
    #[wasm_bindgen]
    pub fn set_memory_limit(&mut self, limit_mb: usize) {
        self.memory_limit = limit_mb * 1024 * 1024;
    }

    // 计算最优的批次大小
    #[wasm_bindgen]
    pub fn calculate_optimal_batch(&self, file_size: usize, chunk_size: usize) -> JsValue {
        let total_chunks = (file_size + chunk_size - 1) / chunk_size;

        // 计算内存需求：每个块需要 chunk_size + 开销
        let chunk_memory_usage = chunk_size + 1024; // 额外开销
        let max_chunks_per_batch = self.memory_limit / chunk_memory_usage;

        // 确保至少处理一个块
        let optimal_batch_size = std::cmp::max(1, std::cmp::min(max_chunks_per_batch, total_chunks));

        let result = serde_json::json!({
            "optimalBatchSize": optimal_batch_size,
            "totalBatches": (total_chunks + optimal_batch_size - 1) / optimal_batch_size,
            "estimatedMemoryUsage": optimal_batch_size * chunk_memory_usage,
            "memoryLimit": self.memory_limit,
            "safe": optimal_batch_size * chunk_memory_usage <= self.memory_limit
        });

        JsValue::from_serde(&result).unwrap()
    }

    // 智能分批处理
    #[wasm_bindgen]
    pub fn compute_smart_batch_md5(
        &self,
        chunks: Array,
        chunk_size: usize,
        batch_size: usize,
    ) -> Result<Array, JsValue> {
        let total_chunks = chunks.length() as usize;
        let actual_batch_size = if batch_size == 0 {
            // 自动计算批次大小
            let chunk_memory_usage = chunk_size + 1024;
            std::cmp::max(1, self.memory_limit / chunk_memory_usage)
        } else {
            batch_size
        };

        let mut all_results = Vec::new();

        // 分批处理
        for batch_start in (0..total_chunks).step_by(actual_batch_size) {
            let batch_end = std::cmp::min(batch_start + actual_batch_size, total_chunks);

            // 处理当前批次
            let batch_results = self.process_single_batch(&chunks, batch_start, batch_end)?;
            all_results.extend(batch_results);

            // 强制清理内存（如果可能）
            Self::cleanup_memory();
        }

        Ok(all_results.into_iter().map(JsValue::from).collect())
    }

    fn process_single_batch(
        &self,
        chunks: &Array,
        batch_start: usize,
        batch_end: usize,
    ) -> Result<Vec<String>, JsValue> {
        let mut batch_chunks = Vec::with_capacity(batch_end - batch_start);

        // 收集当前批次的数据
        for i in batch_start..batch_end {
            let chunk = Uint8Array::from(chunks.get(i as u32));
            batch_chunks.push(chunk.to_vec());
        }

        // 并行计算 MD5
        let results: Vec<String> = batch_chunks
            .par_iter()
            .map(|chunk| {
                let mut hasher = Md5::new();
                hasher.update(&chunk);
                let result = hasher.finalize();
                result.encode_hex()
            })
            .collect();

        Ok(results)
    }

    // 内存清理辅助函数
    fn cleanup_memory() {
        // 在可能的情况下触发垃圾回收
        #[cfg(feature = "wasm_gc")]
        {
            use std::alloc::{alloc, dealloc, Layout};
            // 分配然后立即释放一个小块内存，可能有助于触发 GC
            let layout = Layout::new::<[u8; 1024]>();
            unsafe {
                let ptr = alloc(layout);
                if !ptr.is_null() {
                    dealloc(ptr, layout);
                }
            }
        }
    }
}

#[wasm_bindgen]
pub fn request_memory_increase(additional_pages: u32) -> bool {
    // 尝试增加 WebAssembly 内存
    let current_memory = web_sys::window()
        .and_then(|w| w.performance())
        .map(|_| {
            // 这里可以添加内存增长逻辑
            true
        })
        .unwrap_or(false);

    current_memory
}
