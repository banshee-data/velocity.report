package harness

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"
)

const cataloguePath = "data/experiments/corpora/capture-catalogue.json"

// Version 1 covers single-file PCAPNG cases. The portable identity excludes
// mount paths. The separate corpus and index still describe replay geometry.
type capture struct {
	Corpus    string `json:"corpus"`
	CaseID    string `json:"case_id"`
	CaptureID string `json:"capture_id"`
	Filename  string `json:"filename"`
	Bytes     int64  `json:"bytes"`
	SHA256    string `json:"sha256"`
}
type catalogue struct {
	Version  int       `json:"schema_version"`
	Captures []capture `json:"captures"`
}

var captureHash = regexp.MustCompile(`^sha256:[0-9a-f]{64}$`)

func loadCatalogue(root string) (catalogue, error) {
	var cat catalogue
	if err := readJSON(filepath.Join(root, cataloguePath), &cat); err != nil {
		return cat, err
	}
	if cat.Version != 1 || len(cat.Captures) == 0 {
		return cat, fmt.Errorf("expected non-empty capture catalogue v1")
	}
	seen := map[[2]string]bool{}
	for _, c := range cat.Captures {
		key := [2]string{c.Corpus, c.CaseID}
		validName := filepath.IsLocal(c.Filename) && filepath.Base(c.Filename) == c.Filename &&
			c.Filename != "." && !strings.Contains(c.Filename, ",")
		if seen[key] || c.Corpus == "" || c.CaseID == "" || c.CaptureID == "" ||
			c.Bytes < 28 || !captureHash.MatchString(c.SHA256) || !validName {
			return cat, fmt.Errorf("invalid or duplicate catalogue entry %s/%s", c.Corpus, c.CaseID)
		}
		seen[key] = true
	}
	return cat, nil
}

func caseHost(h Host, c Corpus, id string) Host {
	h = captureHost(h, c)
	if subdir, ok := c.CaseSubdirs[id]; ok {
		h.CaptureSubdir = subdir
	}
	return h
}

type verifiedCapture struct {
	capture
	path   string
	subdir string
	root   string
	info   os.FileInfo
}

// Check for replacement while hashing, building executors or replaying.
func (v verifiedCapture) unchanged() error {
	if v.info == nil {
		return nil
	}
	info, err := os.Stat(v.path)
	if err != nil {
		return err
	}
	if !os.SameFile(v.info, info) || v.info.Size() != info.Size() || !v.info.ModTime().Equal(info.ModTime()) {
		return fmt.Errorf("capture changed after verification: %s", v.path)
	}
	return nil
}

func (c capture) resolve(src string, h Host) (verifiedCapture, error) {
	var v verifiedCapture
	corpus, ok := h.Corpora[c.Corpus]
	if !ok {
		return v, fmt.Errorf("host has no corpus mapping for %s", c.Corpus)
	}
	paths, err := caseCaptures(src, corpus, h, c.CaseID)
	if err != nil {
		return v, err
	}
	binding := caseHost(h, corpus, c.CaseID)
	rel := filepath.Join(binding.CaptureSubdir, c.Filename)
	if len(paths) != 1 || paths[0] != filepath.Join(binding.CaptureRoot, rel) || strings.Contains(paths[0], ",") {
		return v, fmt.Errorf("index disagrees with catalogue, expected only %s, got %v", c.Filename, paths)
	}
	v = verifiedCapture{capture: c, path: paths[0], root: binding.CaptureRoot, subdir: binding.CaptureSubdir}
	return v, nil
}

func (v *verifiedCapture) verify() error {
	// Confine symlink resolution to the archive, including on the Mac.
	dir, err := os.OpenRoot(v.root)
	if err != nil {
		return err
	}
	defer dir.Close()
	rel := filepath.Join(v.subdir, v.Filename)
	info, err := dir.Stat(rel)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("%s is not a regular file", v.path)
	}
	file, err := dir.Open(rel)
	if err != nil {
		return err
	}
	defer file.Close()
	v.info, err = file.Stat()
	if err != nil {
		return err
	}
	var header [12]byte
	if _, err = io.ReadFull(file, header[:]); err != nil {
		return fmt.Errorf("%s: truncated capture header: %w", v.path, err)
	}
	if string(header[:4]) == "XSym" {
		return fmt.Errorf("%s: SMB link stub, check case_subdirs", v.path)
	}
	order := binary.LittleEndian.Uint32(header[8:])
	length := binary.LittleEndian.Uint32(header[4:8])
	if order == 0x4d3c2b1a {
		length = binary.BigEndian.Uint32(header[4:8])
	}
	if !bytes.Equal(header[:4], []byte{0x0a, 0x0d, 0x0d, 0x0a}) ||
		(order != 0x1a2b3c4d && order != 0x4d3c2b1a) || length < 28 || length%4 != 0 || int64(length) > v.Bytes {
		return fmt.Errorf("%s: invalid PCAPNG section header", v.path)
	}
	if v.info.Size() != v.Bytes {
		return fmt.Errorf("%s: expected %d bytes, found %d", v.path, v.Bytes, v.info.Size())
	}
	hash := sha256.New()
	hash.Write(header[:])
	if _, err = io.Copy(hash, file); err != nil {
		return err
	}
	if sum := fmt.Sprintf("sha256:%x", hash.Sum(nil)); sum != v.SHA256 {
		return fmt.Errorf("%s: SHA-256 mismatch, expected %s, found %s", v.path, v.SHA256, sum)
	}
	return v.unchanged()
}

func (cat catalogue) check(src string, h Host, corpus, id string) (verifiedCapture, error) {
	for _, c := range cat.Captures {
		if c.Corpus == corpus && c.CaseID == id {
			v, err := c.resolve(src, h)
			if err == nil {
				err = v.verify()
			}
			if err != nil {
				return v, fmt.Errorf("%s/%s: %w", corpus, id, err)
			}
			return v, nil
		}
	}
	return verifiedCapture{}, fmt.Errorf("no catalogue entry for %s/%s", corpus, id)
}

// CaptureReceipt is emitted only after a complete read of every selected
// file. It contains no machine-specific paths or replay authorisation.
type CaptureReceipt struct {
	Worker    string    `json:"worker"`
	Verified  time.Time `json:"verified_utc"`
	Catalogue catalogue `json:"catalogue"`
}

// VerifyCaptures checks the exact bindings used by the executors, without
// selecting jobs, modifying the use ledger or contacting any publisher.
func VerifyCaptures(root, profile, compare string) (CaptureReceipt, error) {
	var receipt CaptureReceipt
	h, err := readProfile(profile)
	if err != nil {
		return receipt, err
	}
	cat, err := loadCatalogue(root)
	if err != nil {
		return receipt, err
	}
	if compare != "" {
		var other CaptureReceipt
		if err := readJSON(compare, &other); err != nil {
			return receipt, err
		}
		if other.Worker == "" || other.Worker == h.Worker || other.Verified.IsZero() || other.Catalogue.Version != cat.Version || !slices.Equal(other.Catalogue.Captures, cat.Captures) {
			return receipt, fmt.Errorf("need a different worker's complete receipt for the same ordered catalogue")
		}
	}
	var problems []error
	for _, c := range cat.Captures {
		if _, err := cat.check(root, h, c.Corpus, c.CaseID); err != nil {
			problems = append(problems, err)
		}
	}
	if len(problems) > 0 {
		return receipt, errors.Join(problems...)
	}
	return CaptureReceipt{Worker: h.Worker, Verified: time.Now().UTC(), Catalogue: cat}, nil
}
