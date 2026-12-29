// PlayCanvas 2.25 recycles MAP_WRITE buffers for per-draw uniforms. On
// iOS getMappedRange can fail when a buffer returns from mapAsync. Keep
// the engine's allocator, alignment, GPU buffers and bind groups, but
// stage the same bytes in ordinary memory until the next queue submission.
export function useUniformWrites(device) {
    const pool = device.dynamicBuffers;
    const create = pool.createBuffer;
    pool.createBuffer = function (device, size, staging) {
        if (!staging) return create.call(this, device, size, false);
        const bytes = new ArrayBuffer(size);
        return {
            storageFloat32: new Float32Array(bytes),
            storageInt32: new Int32Array(bytes),
            storageUint32: new Uint32Array(bytes),
            destroy() {} // No GPU resources on the staging side.
        };
    };

    // Called immediately before queue.submit. writeBuffer copies its input
    // so the staging storage can return to the pool without a GPU round trip.
    pool.submit = function () {
        this.scheduleSubmit();
        const queue = device.wgpu.queue;
        for (const { stagingBuffer, gpuBuffer, offset, size } of this.usedBuffers) {
            queue.writeBuffer(gpuBuffer.buffer, offset, stagingBuffer.storageUint32.buffer, offset, size);
            this.gpuBuffers.push(gpuBuffer);
            this.stagingBuffers.push(stagingBuffer);
        }
        this.usedBuffers.length = 0;
    };
}
