#!/usr/bin/env bun
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

type NodeSpec = {
	key: string;
	kind: 'phase' | 'milestone' | 'gate' | 'spike' | 'task' | 'decision' | 'release' | 'note';
	title: string;
	status: string;
	body?: string;
	actor?: string;
};

type EdgeSpec = {
	from: string;
	to: string;
	kind:
		'contains' | 'blocks' | 'depends-on' | 'validates' | 'informs' | 'supersedes' | 'relates-to';
	note?: string;
};

type ProjectSpec = {
	slug: string;
	name: string;
	repoPath: string;
	description: string;
	nodes: NodeSpec[];
	edges: EdgeSpec[];
	updates?: Array<{ key: string; status: string; actor: string }>;
};

const PROJECTS: ProjectSpec[] = [
	{
		slug: 'helios-kernel',
		name: 'Helios Microkernel',
		repoPath: '~/Developer/helios-kernel',
		description: 'Capability-based x86_64 and aarch64 microkernel with async VirtIO drivers.',
		nodes: [
			// Phase 0: Boot & Memory
			{
				key: 'phase-0',
				kind: 'phase',
				title: 'Phase 0: Boot & Physical Memory',
				status: 'done',
				body: 'UEFI handoff, early serial console, and 4-level/5-level page table bootstrap.'
			},
			{ key: 'uefi-handoff', kind: 'task', title: 'UEFI GOP & memory map handoff', status: 'done' },
			{ key: 'buddy-alloc', kind: 'milestone', title: 'Buddy frame allocator', status: 'done' },
			{ key: 'slab-cache', kind: 'task', title: 'Per-CPU slab magazine cache', status: 'done' },
			{
				key: 'kaslr-entropy',
				kind: 'spike',
				title: 'RDRAND vs RNDR boot entropy',
				status: 'answered'
			},
			{
				key: 'dec-higher-half',
				kind: 'decision',
				title: 'Pin kernel at -2 GiB higher-half',
				status: 'accepted',
				body: 'Allows mcmodel=kernel on x86_64 while keeping user address space uniform.'
			},
			{
				key: 'gate-boot-smoke',
				kind: 'gate',
				title: 'Gate: QEMU dual-arch boot smoke',
				status: 'passed'
			},

			// Phase 1: Scheduler & IPC
			{
				key: 'phase-1',
				kind: 'phase',
				title: 'Phase 1: Scheduler & Sync IPC',
				status: 'done',
				body: 'Work-stealing SMP scheduler, wait-free endpoint queues, and zero-copy grant rings.'
			},
			{ key: 'smp-bringup', kind: 'task', title: 'APIC/GICv3 SMP core bring-up', status: 'done' },
			{ key: 'eevdf-sched', kind: 'milestone', title: 'EEVDF tickless scheduler', status: 'done' },
			{
				key: 'fastpath-ipc',
				kind: 'task',
				title: 'Register-only 4-word IPC fastpath',
				status: 'done'
			},
			{
				key: 'priority-inherit',
				kind: 'task',
				title: 'Bounded priority inheritance',
				status: 'done'
			},
			{ key: 'futex-wait', kind: 'task', title: 'Kernel futex wait queues', status: 'done' },
			{
				key: 'dec-sync-ipc',
				kind: 'decision',
				title: 'Synchronous call + async notifications',
				status: 'accepted'
			},
			{
				key: 'spike-loom',
				kind: 'spike',
				title: 'Loom formal model for IPC ring',
				status: 'answered'
			},
			{
				key: 'gate-ipc-bench',
				kind: 'gate',
				title: 'Gate: < 350 cycle round-trip IPC',
				status: 'passed'
			},

			// Phase 2: Capability Security & IOMMU
			{
				key: 'phase-2',
				kind: 'phase',
				title: 'Phase 2: Capabilities & Isolation',
				status: 'active',
				body: 'CNode derivation trees, revocation epochs, and hardware IOMMU DMA isolation.'
			},
			{ key: 'cnode-tree', kind: 'milestone', title: 'CNode derivation & minting', status: 'done' },
			{
				key: 'cap-revoke',
				kind: 'task',
				title: 'Lock-free capability revocation pass',
				status: 'doing'
			},
			{
				key: 'asid-pcid',
				kind: 'task',
				title: 'ASID / PCID TLB shootdown batching',
				status: 'done'
			},
			{
				key: 'iommu-dmar',
				kind: 'task',
				title: 'Intel VT-d & ARM SMMUv3 page tables',
				status: 'blocked',
				body: 'Blocked on RMRR reserved-region quirks on Alder Lake test hardware.'
			},
			{
				key: 'spike-rmrr',
				kind: 'spike',
				title: 'Audit ACPI DMAR RMRR exemptions',
				status: 'exploring'
			},
			{
				key: 'dec-epoch-gc',
				kind: 'decision',
				title: 'QSBR epoch reclamation for CNodes',
				status: 'accepted'
			},
			{
				key: 'dec-secomp-bpf',
				kind: 'decision',
				title: 'Reject seccomp-style syscall filters',
				status: 'rejected'
			},
			{
				key: 'gate-iommu',
				kind: 'gate',
				title: 'Gate: Zero unmapped DMA fault leaks',
				status: 'open',
				body: 'Verifies every PCIe device sits inside an isolated IOMMU domain before userland drivers mount.'
			},
			{
				key: 'note-errata',
				kind: 'note',
				title: 'Note: SMMUv3 TLBI_NH_ASID erratum',
				status: 'open'
			},

			// Phase 3: VirtIO Drivers & NVMe
			{
				key: 'phase-3',
				kind: 'phase',
				title: 'Phase 3: Userland Drivers & Storage',
				status: 'active',
				body: 'io_uring-style submission rings for NVMe, VirtIO-net, and VirtIO-blk.'
			},
			{ key: 'driver-sdk', kind: 'milestone', title: 'Rust userland driver SDK', status: 'done' },
			{
				key: 'virtio-blk',
				kind: 'task',
				title: 'VirtIO-blk split & packed queues',
				status: 'done'
			},
			{
				key: 'virtio-net',
				kind: 'task',
				title: 'VirtIO-net zero-copy rx/tx rings',
				status: 'doing'
			},
			{ key: 'nvme-queues', kind: 'task', title: 'Multi-queue NVMe admin + I/O', status: 'doing' },
			{ key: 'ext4-ro', kind: 'task', title: 'Read-only ext4 extent walker', status: 'todo' },
			{ key: 'tmpfs-cow', kind: 'task', title: 'Copy-on-write page-cache tmpfs', status: 'todo' },
			{
				key: 'spike-dma-pool',
				kind: 'spike',
				title: 'Pre-pinned bounce buffer sizing',
				status: 'question'
			},
			{
				key: 'dec-driver-restart',
				kind: 'decision',
				title: 'Supervisor restarts crashed drivers',
				status: 'proposed'
			},
			{
				key: 'gate-nvme-fuzz',
				kind: 'gate',
				title: 'Gate: 72h power-loss NVMe replay',
				status: 'failed'
			},

			// Phase 4: POSIX, Networking & Release
			{
				key: 'phase-4',
				kind: 'phase',
				title: 'Phase 4: POSIX, Net & v1.0 Release',
				status: 'planned',
				body: 'musl-compatible syscall personality, zero-copy TCP/IP, sanitizer soak, and reproducible ISO.'
			},
			{ key: 'elf-ldso', kind: 'task', title: 'Dynamic ELF loader & TLS setup', status: 'todo' },
			{
				key: 'posix-vfs',
				kind: 'milestone',
				title: 'POSIX fd & pipe personality',
				status: 'planned'
			},
			{ key: 'pty-tty', kind: 'task', title: 'Pseudo-terminal & job control', status: 'todo' },
			{ key: 'proc-spawn', kind: 'task', title: 'posix_spawn without fork()', status: 'todo' },
			{ key: 'tcp-cubic', kind: 'task', title: 'Zero-copy CUBIC TCP/IP stack', status: 'todo' },
			{ key: 'kasan-shadow', kind: 'task', title: 'KASAN & KCFI kernel hardening', status: 'todo' },
			{
				key: 'dec-no-fork',
				kind: 'decision',
				title: 'Omit fork() in favor of posix_spawn',
				status: 'accepted'
			},
			{ key: 'spike-xdp', kind: 'spike', title: 'eBPF/XDP packet filter JIT', status: 'question' },
			{
				key: 'gate-busybox',
				kind: 'gate',
				title: 'Gate: Boot BusyBox ash interactively',
				status: 'open'
			},
			{
				key: 'gate-syzkaller',
				kind: 'gate',
				title: 'Gate: 10M Syzkaller syscall corpus',
				status: 'open'
			},
			{
				key: 'rel-v10-lts',
				kind: 'release',
				title: 'Helios 1.0 Developer Release',
				status: 'planned'
			}
		],
		edges: [
			// Phase 0
			{ from: 'phase-0', to: 'uefi-handoff', kind: 'contains' },
			{ from: 'phase-0', to: 'buddy-alloc', kind: 'contains' },
			{ from: 'phase-0', to: 'slab-cache', kind: 'contains' },
			{ from: 'phase-0', to: 'kaslr-entropy', kind: 'contains' },
			{ from: 'phase-0', to: 'dec-higher-half', kind: 'contains' },
			{ from: 'phase-0', to: 'gate-boot-smoke', kind: 'contains' },
			{ from: 'buddy-alloc', to: 'uefi-handoff', kind: 'depends-on' },
			{ from: 'slab-cache', to: 'buddy-alloc', kind: 'depends-on' },
			{ from: 'kaslr-entropy', to: 'dec-higher-half', kind: 'informs' },
			{ from: 'gate-boot-smoke', to: 'slab-cache', kind: 'depends-on' },
			{ from: 'gate-boot-smoke', to: 'dec-higher-half', kind: 'validates' },

			// Phase 1
			{ from: 'phase-1', to: 'smp-bringup', kind: 'contains' },
			{ from: 'phase-1', to: 'eevdf-sched', kind: 'contains' },
			{ from: 'phase-1', to: 'fastpath-ipc', kind: 'contains' },
			{ from: 'phase-1', to: 'priority-inherit', kind: 'contains' },
			{ from: 'phase-1', to: 'futex-wait', kind: 'contains' },
			{ from: 'phase-1', to: 'dec-sync-ipc', kind: 'contains' },
			{ from: 'phase-1', to: 'spike-loom', kind: 'contains' },
			{ from: 'phase-1', to: 'gate-ipc-bench', kind: 'contains' },
			{ from: 'phase-1', to: 'phase-0', kind: 'depends-on' },
			{ from: 'smp-bringup', to: 'gate-boot-smoke', kind: 'depends-on' },
			{ from: 'eevdf-sched', to: 'smp-bringup', kind: 'depends-on' },
			{ from: 'fastpath-ipc', to: 'eevdf-sched', kind: 'depends-on' },
			{ from: 'priority-inherit', to: 'fastpath-ipc', kind: 'depends-on' },
			{ from: 'futex-wait', to: 'eevdf-sched', kind: 'depends-on' },
			{ from: 'spike-loom', to: 'dec-sync-ipc', kind: 'validates' },
			{ from: 'dec-sync-ipc', to: 'fastpath-ipc', kind: 'informs' },
			{ from: 'gate-ipc-bench', to: 'priority-inherit', kind: 'depends-on' },
			{ from: 'gate-ipc-bench', to: 'futex-wait', kind: 'depends-on' },

			// Phase 2
			{ from: 'phase-2', to: 'cnode-tree', kind: 'contains' },
			{ from: 'phase-2', to: 'cap-revoke', kind: 'contains' },
			{ from: 'phase-2', to: 'asid-pcid', kind: 'contains' },
			{ from: 'phase-2', to: 'iommu-dmar', kind: 'contains' },
			{ from: 'phase-2', to: 'spike-rmrr', kind: 'contains' },
			{ from: 'phase-2', to: 'dec-epoch-gc', kind: 'contains' },
			{ from: 'phase-2', to: 'dec-secomp-bpf', kind: 'contains' },
			{ from: 'phase-2', to: 'gate-iommu', kind: 'contains' },
			{ from: 'phase-2', to: 'note-errata', kind: 'contains' },
			{ from: 'phase-2', to: 'phase-1', kind: 'depends-on' },
			{ from: 'cnode-tree', to: 'gate-ipc-bench', kind: 'depends-on' },
			{ from: 'cap-revoke', to: 'cnode-tree', kind: 'depends-on' },
			{ from: 'dec-epoch-gc', to: 'cap-revoke', kind: 'informs' },
			{ from: 'dec-secomp-bpf', to: 'cnode-tree', kind: 'relates-to' },
			{ from: 'asid-pcid', to: 'cnode-tree', kind: 'depends-on' },
			{ from: 'spike-rmrr', to: 'iommu-dmar', kind: 'informs' },
			{ from: 'iommu-dmar', to: 'asid-pcid', kind: 'depends-on' },
			{ from: 'note-errata', to: 'iommu-dmar', kind: 'relates-to' },
			{ from: 'gate-iommu', to: 'iommu-dmar', kind: 'depends-on' },
			{ from: 'gate-iommu', to: 'cap-revoke', kind: 'depends-on' },

			// Phase 3
			{ from: 'phase-3', to: 'driver-sdk', kind: 'contains' },
			{ from: 'phase-3', to: 'virtio-blk', kind: 'contains' },
			{ from: 'phase-3', to: 'virtio-net', kind: 'contains' },
			{ from: 'phase-3', to: 'nvme-queues', kind: 'contains' },
			{ from: 'phase-3', to: 'ext4-ro', kind: 'contains' },
			{ from: 'phase-3', to: 'tmpfs-cow', kind: 'contains' },
			{ from: 'phase-3', to: 'spike-dma-pool', kind: 'contains' },
			{ from: 'phase-3', to: 'dec-driver-restart', kind: 'contains' },
			{ from: 'phase-3', to: 'gate-nvme-fuzz', kind: 'contains' },
			{ from: 'driver-sdk', to: 'cnode-tree', kind: 'depends-on' },
			{ from: 'virtio-blk', to: 'driver-sdk', kind: 'depends-on' },
			{ from: 'virtio-net', to: 'driver-sdk', kind: 'depends-on' },
			{ from: 'nvme-queues', to: 'driver-sdk', kind: 'depends-on' },
			{
				from: 'gate-iommu',
				to: 'nvme-queues',
				kind: 'blocks',
				note: 'IOMMU domain required before bare-metal NVMe'
			},
			{ from: 'ext4-ro', to: 'virtio-blk', kind: 'depends-on' },
			{ from: 'tmpfs-cow', to: 'driver-sdk', kind: 'depends-on' },
			{ from: 'spike-dma-pool', to: 'virtio-net', kind: 'informs' },
			{ from: 'dec-driver-restart', to: 'virtio-net', kind: 'informs' },
			{ from: 'gate-nvme-fuzz', to: 'nvme-queues', kind: 'depends-on' },
			{ from: 'gate-nvme-fuzz', to: 'ext4-ro', kind: 'depends-on' },

			// Phase 4
			{ from: 'phase-4', to: 'elf-ldso', kind: 'contains' },
			{ from: 'phase-4', to: 'posix-vfs', kind: 'contains' },
			{ from: 'phase-4', to: 'pty-tty', kind: 'contains' },
			{ from: 'phase-4', to: 'proc-spawn', kind: 'contains' },
			{ from: 'phase-4', to: 'tcp-cubic', kind: 'contains' },
			{ from: 'phase-4', to: 'kasan-shadow', kind: 'contains' },
			{ from: 'phase-4', to: 'dec-no-fork', kind: 'contains' },
			{ from: 'phase-4', to: 'spike-xdp', kind: 'contains' },
			{ from: 'phase-4', to: 'gate-busybox', kind: 'contains' },
			{ from: 'phase-4', to: 'gate-syzkaller', kind: 'contains' },
			{ from: 'phase-4', to: 'rel-v10-lts', kind: 'contains' },
			{ from: 'phase-4', to: 'phase-3', kind: 'depends-on' },
			{ from: 'elf-ldso', to: 'ext4-ro', kind: 'depends-on' },
			{ from: 'posix-vfs', to: 'tmpfs-cow', kind: 'depends-on' },
			{ from: 'posix-vfs', to: 'ext4-ro', kind: 'depends-on' },
			{ from: 'pty-tty', to: 'posix-vfs', kind: 'depends-on' },
			{ from: 'proc-spawn', to: 'elf-ldso', kind: 'depends-on' },
			{ from: 'tcp-cubic', to: 'virtio-net', kind: 'depends-on' },
			{ from: 'kasan-shadow', to: 'slab-cache', kind: 'depends-on' },
			{ from: 'dec-no-fork', to: 'proc-spawn', kind: 'informs' },
			{ from: 'spike-xdp', to: 'tcp-cubic', kind: 'informs' },
			{ from: 'gate-busybox', to: 'pty-tty', kind: 'depends-on' },
			{ from: 'gate-busybox', to: 'proc-spawn', kind: 'depends-on' },
			{ from: 'gate-busybox', to: 'gate-nvme-fuzz', kind: 'depends-on' },
			{ from: 'gate-syzkaller', to: 'kasan-shadow', kind: 'depends-on' },
			{ from: 'gate-syzkaller', to: 'tcp-cubic', kind: 'depends-on' },
			{ from: 'rel-v10-lts', to: 'gate-busybox', kind: 'depends-on' },
			{ from: 'rel-v10-lts', to: 'gate-syzkaller', kind: 'depends-on' },
			{ from: 'rel-v10-lts', to: 'gate-iommu', kind: 'depends-on' }
		],
		updates: [
			{ key: 'gate-nvme-fuzz', status: 'failed', actor: 'agent:ci-runner' },
			{ key: 'iommu-dmar', status: 'blocked', actor: 'agent:kernel-dev' },
			{ key: 'cap-revoke', status: 'doing', actor: 'agent:kernel-dev' }
		]
	},
	{
		slug: 'lattice-db',
		name: 'Lattice Distributed SQL',
		repoPath: '~/Developer/lattice-db',
		description: 'Raft-replicated MVCC SQL engine with vectorized query execution.',
		nodes: [
			{ key: 'phase-0', kind: 'phase', title: 'Phase 0: Raft Consensus Core', status: 'done' },
			{ key: 'wal-segment', kind: 'task', title: 'CRC32C segmented Raft WAL', status: 'done' },
			{ key: 'raft-election', kind: 'milestone', title: 'Pre-vote & leader lease', status: 'done' },
			{ key: 'snapshot-stream', kind: 'task', title: 'Chunked snapshot streaming', status: 'done' },
			{
				key: 'dec-joint-cfg',
				kind: 'decision',
				title: 'Single-server membership changes',
				status: 'accepted'
			},
			{
				key: 'gate-jepsen-raft',
				kind: 'gate',
				title: 'Gate: Partition linearizability',
				status: 'passed'
			},

			{ key: 'phase-1', kind: 'phase', title: 'Phase 1: MVCC Storage Engine', status: 'active' },
			{ key: 'btree-latch', kind: 'task', title: 'Optimistic lock-coupled B+Tree', status: 'done' },
			{ key: 'hlc-clock', kind: 'milestone', title: 'Hybrid logical clock (HLC)', status: 'done' },
			{
				key: 'write-intent',
				kind: 'task',
				title: 'Transaction write-intent resolution',
				status: 'doing'
			},
			{
				key: 'lsm-compact',
				kind: 'task',
				title: 'Leveled SSTable compaction pacing',
				status: 'blocked',
				body: 'Blocked on NVMe queue-depth backpressure regression.'
			},
			{
				key: 'spike-zstd',
				kind: 'spike',
				title: 'Zstd dictionary per-column page',
				status: 'exploring'
			},
			{ key: 'gate-ssi', kind: 'gate', title: 'Gate: Serializable snapshot suite', status: 'open' },

			{ key: 'phase-2', kind: 'phase', title: 'Phase 2: Cost-Based Planner', status: 'active' },
			{
				key: 'cascades-opt',
				kind: 'milestone',
				title: 'Cascades memo & rule explorer',
				status: 'active'
			},
			{
				key: 'hll-stats',
				kind: 'task',
				title: 'HyperLogLog & equi-height histograms',
				status: 'done'
			},
			{ key: 'hash-join', kind: 'task', title: 'Vectorized SIMD hash join', status: 'doing' },
			{ key: 'spill-sort', kind: 'task', title: 'External merge-sort disk spill', status: 'todo' },
			{
				key: 'dec-arrow-batch',
				kind: 'decision',
				title: '2048-row columnar batch layout',
				status: 'accepted'
			},

			{
				key: 'phase-3',
				kind: 'phase',
				title: 'Phase 3: PGWire & Chaos Release',
				status: 'planned'
			},
			{
				key: 'pgwire-v3',
				kind: 'task',
				title: 'PostgreSQL v3 extended query protocol',
				status: 'todo'
			},
			{ key: 'tls-scram', kind: 'task', title: 'SCRAM-SHA-256 & mTLS auth', status: 'todo' },
			{
				key: 'chaos-nemesis',
				kind: 'milestone',
				title: 'Clock-skew & packet-loss nemesis',
				status: 'planned'
			},
			{ key: 'rel-v10', kind: 'release', title: 'Lattice v1.0 RC1', status: 'planned' }
		],
		edges: [
			{ from: 'phase-0', to: 'wal-segment', kind: 'contains' },
			{ from: 'phase-0', to: 'raft-election', kind: 'contains' },
			{ from: 'phase-0', to: 'snapshot-stream', kind: 'contains' },
			{ from: 'phase-0', to: 'dec-joint-cfg', kind: 'contains' },
			{ from: 'phase-0', to: 'gate-jepsen-raft', kind: 'contains' },
			{ from: 'raft-election', to: 'wal-segment', kind: 'depends-on' },
			{ from: 'snapshot-stream', to: 'raft-election', kind: 'depends-on' },
			{ from: 'dec-joint-cfg', to: 'raft-election', kind: 'informs' },
			{ from: 'gate-jepsen-raft', to: 'snapshot-stream', kind: 'depends-on' },

			{ from: 'phase-1', to: 'btree-latch', kind: 'contains' },
			{ from: 'phase-1', to: 'hlc-clock', kind: 'contains' },
			{ from: 'phase-1', to: 'write-intent', kind: 'contains' },
			{ from: 'phase-1', to: 'lsm-compact', kind: 'contains' },
			{ from: 'phase-1', to: 'spike-zstd', kind: 'contains' },
			{ from: 'phase-1', to: 'gate-ssi', kind: 'contains' },
			{ from: 'phase-1', to: 'phase-0', kind: 'depends-on' },
			{ from: 'btree-latch', to: 'gate-jepsen-raft', kind: 'depends-on' },
			{ from: 'write-intent', to: 'hlc-clock', kind: 'depends-on' },
			{ from: 'write-intent', to: 'btree-latch', kind: 'depends-on' },
			{ from: 'lsm-compact', to: 'btree-latch', kind: 'depends-on' },
			{ from: 'spike-zstd', to: 'lsm-compact', kind: 'informs' },
			{ from: 'gate-ssi', to: 'write-intent', kind: 'depends-on' },
			{ from: 'gate-ssi', to: 'lsm-compact', kind: 'depends-on' },

			{ from: 'phase-2', to: 'cascades-opt', kind: 'contains' },
			{ from: 'phase-2', to: 'hll-stats', kind: 'contains' },
			{ from: 'phase-2', to: 'hash-join', kind: 'contains' },
			{ from: 'phase-2', to: 'spill-sort', kind: 'contains' },
			{ from: 'phase-2', to: 'dec-arrow-batch', kind: 'contains' },
			{ from: 'cascades-opt', to: 'hll-stats', kind: 'depends-on' },
			{ from: 'hash-join', to: 'cascades-opt', kind: 'depends-on' },
			{ from: 'dec-arrow-batch', to: 'hash-join', kind: 'informs' },
			{ from: 'spill-sort', to: 'hash-join', kind: 'depends-on' },

			{ from: 'phase-3', to: 'pgwire-v3', kind: 'contains' },
			{ from: 'phase-3', to: 'tls-scram', kind: 'contains' },
			{ from: 'phase-3', to: 'chaos-nemesis', kind: 'contains' },
			{ from: 'phase-3', to: 'rel-v10', kind: 'contains' },
			{ from: 'phase-3', to: 'phase-2', kind: 'depends-on' },
			{ from: 'pgwire-v3', to: 'gate-ssi', kind: 'depends-on' },
			{ from: 'tls-scram', to: 'pgwire-v3', kind: 'depends-on' },
			{ from: 'chaos-nemesis', to: 'tls-scram', kind: 'depends-on' },
			{ from: 'rel-v10', to: 'chaos-nemesis', kind: 'depends-on' }
		],
		updates: [
			{ key: 'lsm-compact', status: 'blocked', actor: 'agent:storage-bot' },
			{ key: 'cascades-opt', status: 'active', actor: 'agent:planner' }
		]
	},
	{
		slug: 'aether-audio',
		name: 'Aether DSP Workstation',
		repoPath: '~/Developer/aether-audio',
		description: 'Lock-free modular audio graph with GPU-accelerated spectrogram UI.',
		nodes: [
			{ key: 'phase-0', kind: 'phase', title: 'Phase 0: Real-Time Audio Core', status: 'done' },
			{ key: 'spsc-ring', kind: 'task', title: 'Wait-free SPSC parameter ring', status: 'done' },
			{
				key: 'coreaudio-pipe',
				kind: 'task',
				title: 'CoreAudio & PipeWire backends',
				status: 'done'
			},
			{ key: 'gate-xrun', kind: 'gate', title: 'Gate: Zero xruns at 64 samples', status: 'passed' },

			{ key: 'phase-1', kind: 'phase', title: 'Phase 1: Polyphonic Graph', status: 'active' },
			{
				key: 'topo-sort',
				kind: 'milestone',
				title: 'Real-time safe graph compiler',
				status: 'done'
			},
			{
				key: 'oversample-fir',
				kind: 'task',
				title: '8x SIMD polyphase oversampler',
				status: 'doing'
			},
			{ key: 'clap-host', kind: 'task', title: 'CLAP plugin thread-pool host', status: 'todo' },
			{
				key: 'gate-denormals',
				kind: 'gate',
				title: 'Gate: FTZ/DAZ denormal audit',
				status: 'open'
			},

			{ key: 'phase-2', kind: 'phase', title: 'Phase 2: Spectrogram Canvas', status: 'planned' },
			{
				key: 'wgpu-waterfall',
				kind: 'task',
				title: 'wgpu 120fps FFT waterfall shader',
				status: 'todo'
			},
			{ key: 'rel-alpha', kind: 'release', title: 'Aether Studio 0.2 Alpha', status: 'planned' }
		],
		edges: [
			{ from: 'phase-0', to: 'spsc-ring', kind: 'contains' },
			{ from: 'phase-0', to: 'coreaudio-pipe', kind: 'contains' },
			{ from: 'phase-0', to: 'gate-xrun', kind: 'contains' },
			{ from: 'coreaudio-pipe', to: 'spsc-ring', kind: 'depends-on' },
			{ from: 'gate-xrun', to: 'coreaudio-pipe', kind: 'depends-on' },
			{ from: 'phase-1', to: 'topo-sort', kind: 'contains' },
			{ from: 'phase-1', to: 'oversample-fir', kind: 'contains' },
			{ from: 'phase-1', to: 'clap-host', kind: 'contains' },
			{ from: 'phase-1', to: 'gate-denormals', kind: 'contains' },
			{ from: 'topo-sort', to: 'gate-xrun', kind: 'depends-on' },
			{ from: 'oversample-fir', to: 'topo-sort', kind: 'depends-on' },
			{ from: 'clap-host', to: 'topo-sort', kind: 'depends-on' },
			{ from: 'gate-denormals', to: 'oversample-fir', kind: 'depends-on' },
			{ from: 'phase-2', to: 'wgpu-waterfall', kind: 'contains' },
			{ from: 'phase-2', to: 'rel-alpha', kind: 'contains' },
			{ from: 'wgpu-waterfall', to: 'spsc-ring', kind: 'depends-on' },
			{ from: 'rel-alpha', to: 'gate-denormals', kind: 'depends-on' }
		]
	},
	{
		slug: 'compass-cli',
		name: 'Compass Field Sync',
		repoPath: '~/Developer/compass-cli',
		description: 'Content-addressed offline workspace sync over WireGuard and S3.',
		nodes: [
			{ key: 'phase-0', kind: 'phase', title: 'Phase 0: Merkle Chunk Store', status: 'done' },
			{ key: 'blake3-cdc', kind: 'task', title: 'FastCDC + BLAKE3 chunker', status: 'done' },
			{ key: 'delta-pack', kind: 'milestone', title: 'Packfile delta negotiation', status: 'done' },
			{
				key: 'gate-corrupt',
				kind: 'gate',
				title: 'Gate: Bitrot verification pass',
				status: 'passed'
			},
			{ key: 'rel-100', kind: 'release', title: 'Compass v1.0.0', status: 'shipped' }
		],
		edges: [
			{ from: 'phase-0', to: 'blake3-cdc', kind: 'contains' },
			{ from: 'phase-0', to: 'delta-pack', kind: 'contains' },
			{ from: 'phase-0', to: 'gate-corrupt', kind: 'contains' },
			{ from: 'phase-0', to: 'rel-100', kind: 'contains' },
			{ from: 'delta-pack', to: 'blake3-cdc', kind: 'depends-on' },
			{ from: 'gate-corrupt', to: 'delta-pack', kind: 'depends-on' },
			{ from: 'rel-100', to: 'gate-corrupt', kind: 'depends-on' }
		]
	}
];

function runAnt(antBin: string, dataDir: string, actor: string, args: string[]): void {
	const res = spawnSync(antBin, ['--json', '--actor', actor, ...args], {
		env: { ...process.env, ANT_CENTER_DATA_DIR: dataDir },
		encoding: 'utf8'
	});
	if (res.status !== 0) {
		throw new Error(`ant ${args.join(' ')} failed (${res.status}): ${res.stderr || res.stdout}`);
	}
}

export function resolveAntBin(repoRoot: string): string {
	for (const candidate of [
		path.join(repoRoot, 'target/debug/ant'),
		path.join(repoRoot, 'target/release/ant')
	]) {
		if (existsSync(candidate)) return candidate;
	}
	execFileSync('cargo', ['build', '-p', 'ant-center-cli'], { cwd: repoRoot, stdio: 'inherit' });
	return path.join(repoRoot, 'target/debug/ant');
}

export function seedDemoData(repoRoot: string, dataDir: string): void {
	const antBin = resolveAntBin(repoRoot);
	rmSync(dataDir, { recursive: true, force: true });
	mkdirSync(dataDir, { recursive: true });

	for (const project of PROJECTS) {
		runAnt(antBin, dataDir, 'agent:architect', [
			'project',
			'add',
			project.slug,
			'--name',
			project.name,
			'--path',
			project.repoPath,
			'--description',
			project.description
		]);
		for (const node of project.nodes) {
			const args = [
				'node',
				'set',
				node.key,
				'--project',
				project.slug,
				'--kind',
				node.kind,
				'--title',
				node.title,
				'--status',
				node.status
			];
			if (node.body) args.push('--body', node.body);
			runAnt(antBin, dataDir, node.actor ?? 'agent:architect', args);
		}
		for (const edge of project.edges) {
			const args = [
				'edge',
				'add',
				edge.from,
				edge.to,
				'--project',
				project.slug,
				'--kind',
				edge.kind
			];
			if (edge.note) args.push('--note', edge.note);
			runAnt(antBin, dataDir, 'agent:architect', args);
		}
		for (const upd of project.updates ?? []) {
			runAnt(antBin, dataDir, upd.actor, [
				'node',
				'status',
				upd.key,
				upd.status,
				'--project',
				project.slug
			]);
		}
	}
}

if (import.meta.main) {
	const repoRoot = path.resolve(import.meta.dir, '..');
	const targetDir = process.env.ANT_CENTER_DATA_DIR || path.join(repoRoot, '.demo-data');
	seedDemoData(repoRoot, targetDir);
	console.log(`Seeded ${PROJECTS.length} demo projects into ${targetDir}`);
}
