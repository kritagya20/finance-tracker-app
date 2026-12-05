package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDiscoverUpMigrations_SortingAndValidation(t *testing.T) {
	tmp := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(tmp, "000002_second.up.sql"), []byte("SELECT 2;"), 0o600))
	require.NoError(t, os.WriteFile(filepath.Join(tmp, "000001_first.up.sql"), []byte("SELECT 1;"), 0o600))
	require.NoError(t, os.WriteFile(filepath.Join(tmp, "000001_first.down.sql"), []byte("DROP TABLE x;"), 0o600))
	require.NoError(t, os.WriteFile(filepath.Join(tmp, "000003_third.up.sql"), []byte("SELECT 3;"), 0o600))

	files, err := discoverUpMigrations(tmp)
	require.NoError(t, err)
	require.Len(t, files, 3)
	assert.Equal(t, "000001", files[0].Version)
	assert.Equal(t, "000002", files[1].Version)
	assert.Equal(t, "000003", files[2].Version)
}

func TestDiscoverUpMigrations_RejectsBadNameOrEmptyDir(t *testing.T) {
	emptyDir := t.TempDir()
	_, err := discoverUpMigrations(emptyDir)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "no *.up.sql")

	badDir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(badDir, "badname.up.sql"), []byte("SELECT 1;"), 0o600))
	_, err = discoverUpMigrations(badDir)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "invalid migration filename")
}

func TestRunMigrations_RequiresDatabaseURL(t *testing.T) {
	_, err := runMigrations(context.Background(), "", "../../migrations")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "DATABASE_URL")
}
