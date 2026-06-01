use wasm_bindgen::prelude::*;
use rayon::prelude::*;
use hex::ToHex;
use js_sys::{Array, SharedArrayBuffer, Uint8Array};
use md5::{Digest, Md5};
use serde::{Deserialize, Serialize};

#[wasm_bindgen]
pub fn compute_md5(file: &[u8]) -> String {
    let mut hasher = Md5::new();
    hasher.update(file);
    let result = hasher.finalize();
    format!("{:x}", result)
}

#[wasm_bindgen]
pub fn compute_large_data_parallel(data: Vec<u8>, chunk_size: usize) -> Vec<String> {
    data.par_chunks(chunk_size)
        .map(|chunk| {
            let mut hasher = Md5::new();
            hasher.update(&chunk);
            let result = hasher.finalize();
            result.encode_hex()
        })
        .collect()
    // // let sequential_chain_hash = {
    // //     let mut previous_hash = String::from("");
    // //     for chunk in data.chunks(chunk_size) {
    // //         let mut hasher = Md5::new();
    // //         hasher.update(previous_hash.as_bytes());
    // //         hasher.update(chunk);
    // //         let result = hasher.finalize_reset();
    // //         previous_hash = format!("{:x}", result);
    // //     }
    // // };
    // let merkle_root_hash = build_merkle_tree(&hashes);
    // hashes
}

#[wasm_bindgen]
pub fn compute_hybrid_md5_parallel(chunks: Array) -> String {
    let chunk_count = chunks.length();

    // 使用单个向量收集所有处理后的数据，避免多次分配
    let processed_chunks: Vec<Vec<u8>> = (0..chunk_count)
        .map(|i| {
            // 在主线程中转换数据
            let chunk = Uint8Array::from(chunks.get(i));
            chunk.to_vec()
        })
        .collect();

    // 并行预处理：可以在这里添加实际的并行处理逻辑
    // 例如：数据压缩、格式转换、加密等

    // 顺序计算 MD5
    let mut hasher = Md5::new();
    for chunk in processed_chunks {
        hasher.update(&chunk);
    }

    let result = hasher.finalize();
    format!("{:x}", result)
}

// 使用外部内存（Advanced）
// 用于处理从 SharedArrayBuffer 传来的数据
#[wasm_bindgen]
pub fn compute_md5_shared_memory(
    sab: SharedArrayBuffer,
    offset: usize,
    length: usize,
    chunk_size: usize,
) -> Result<Vec<String>, JsValue> {
    let uint8_array = Uint8Array::new(&sab);

    // 获取指定范围的数据
    let data = uint8_array.subarray(offset as u32, (offset + length) as u32);
    let data_vec = data.to_vec();

    // 使用 Rayon 并行计算 MD5
    let results: Vec<String> = data_vec
        .par_chunks(chunk_size)
        .map(|chunk| {
            let mut hasher = Md5::new();
            hasher.update(&chunk);
            let result = hasher.finalize();
            result.encode_hex()
        })
        .collect();

    Ok(results)
}

// 直接处理整个 SharedArrayBuffer 的简化版本
#[wasm_bindgen]
pub fn compute_entire_buffer_md5(
    sab: SharedArrayBuffer,
    chunk_size: usize,
) -> Result<Vec<String>, JsValue> {
    let uint8_array = Uint8Array::new(&sab);
    let length = uint8_array.length() as usize;

    compute_md5_shared_memory(sab, 0, length, chunk_size)
}

#[wasm_bindgen]
pub fn compute_multiple_chunks_md5_parallel(chunks: Array) -> Array {

    // 将js_sys::Array转换为Vec<Vec<u8>>
    let chunks_vec: Vec<Vec<u8>> = chunks
        .iter()
        .map(|chunk| Uint8Array::from(chunk).to_vec())
        .collect();

    // 使用Rayon并行计算
    let results: Vec<String> = chunks_vec
        .par_iter()
        .map(|chunk| {
            let mut hasher = Md5::new();
            hasher.update(chunk);
            let result = hasher.finalize();
            result.encode_hex()
        })
        .collect();

    results.into_iter().map(JsValue::from).collect()
}

#[derive(Serialize, Deserialize)]
struct HashResults {
    file_hash: String,
    chunk_hashes: Vec<String>,
}

#[wasm_bindgen]
pub fn compute_file_md5(data: Vec<u8>) -> String {
    let mut hasher = Md5::new();
    hasher.update(&data);
    let result = hasher.finalize();
    format!("{:x}", result)
}

// 保留原有功能，但添加文件整体哈希
#[wasm_bindgen]
pub fn compute_large_data_parallel_with_file_hash(
    data: Vec<u8>,
    chunk_size: usize
) -> JsValue {
    // 计算文件整体哈希
    let file_hash = compute_file_md5(data.clone());

    // 并行计算分块哈希
    let chunk_hashes: Vec<String> = data
        .par_chunks(chunk_size)
        .map(|chunk| {
            let mut hasher = Md5::new();
            hasher.update(chunk);
            let result = hasher.finalize();
            format!("{:x}", result)
        })
        .collect();

    let results = HashResults {
        file_hash,
        chunk_hashes,
    };

    serde_wasm_bindgen::to_value(&results).unwrap()
}
fn build_merkle_tree(leaf_hashes: &[String]) -> String {
    if leaf_hashes.is_empty() {
        return String::new();
    }

    let mut current_level = leaf_hashes.to_vec();

    while current_level.len() > 1 {
        let mut next_level = Vec::new();

        for chunk in current_level.chunks(2) {
            let combined = if chunk.len() == 2 {
                format!("{}{}", chunk[0], chunk[1])
            } else {
                format!("{}{}", chunk[0], chunk[0]) // 重复最后一个
            };
            let mut hasher = Md5::new();
            hasher.update(combined.as_bytes());
            let parent_result = hasher.finalize();
            next_level.push(parent_result.encode_hex());
        }

        current_level = next_level;
    }

    current_level[0].clone()
}

#[wasm_bindgen]
pub fn compute_comprehensive_file_hash(data: Vec<u8>, chunk_size: usize) -> JsValue {
    use serde::{Serialize, Deserialize};

    #[derive(Serialize, Deserialize)]
    struct ComprehensiveResult {
        // 传统文件哈希
        traditional_file_hash: String,
        // 从分块构建的 Merkle 根哈希
        merkle_root_hash: String,
        // 顺序哈希链的最终哈希
        sequential_chain_hash: String,
        // 所有分块的独立哈希
        chunk_hashes: Vec<String>,
        // 验证：传统哈希是否与 Merkle 根匹配（通常不会）
        hashes_match: bool,
    }

    // 1. 传统文件哈希
    let traditional_file_hash = {
        let mut hasher = Md5::new();
        hasher.update(&data);
        let result = hasher.finalize();
        format!("{:x}", result)
    };

    // 2. 并行计算分块哈希
    let chunk_hashes: Vec<String> = data
        .par_chunks(chunk_size)
        .map(|chunk| {
            let mut hasher = Md5::new();
            hasher.update(chunk);
            let result = hasher.finalize();
            format!("{:x}", result)
        })
        .collect();

    // 3. 从分块哈希构建 Merkle 树
    let merkle_root_hash = build_merkle_tree(&chunk_hashes);

    // 4. 顺序哈希链
    let sequential_chain_hash = {
        let mut previous_hash = String::from("");
        for chunk in data.chunks(chunk_size) {
            let mut hasher = Md5::new();
            hasher.update(previous_hash.as_bytes());
            hasher.update(chunk);
            let result = hasher.finalize_reset();
            previous_hash = format!("{:x}", result);
        }
        previous_hash
    };

    let result = ComprehensiveResult {
        traditional_file_hash,
        merkle_root_hash,
        sequential_chain_hash,
        chunk_hashes,
        hashes_match: false, // 这些哈希值通常不会相等
    };

    serde_wasm_bindgen::to_value(&result).unwrap()
}