package response

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestJSONResponse(t *testing.T) {
	rec := httptest.NewRecorder()
	type SampleData struct {
		Name string `json:"name"`
	}

	JSON(rec, http.StatusOK, "fetched successfully", SampleData{Name: "Kritagya"}, map[string]int{"count": 1})

	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json; charset=utf-8", rec.Header().Get("Content-Type"))

	var res ResponseEnvelope
	err := json.Unmarshal(rec.Body.Bytes(), &res)
	assert.NoError(t, err)
	assert.True(t, res.Success)
	assert.Equal(t, http.StatusOK, res.StatusCode)
	assert.Equal(t, "fetched successfully", res.Message)

	dataMap, ok := res.Data.(map[string]interface{})
	assert.True(t, ok)
	assert.Equal(t, "Kritagya", dataMap["name"])
}

func TestErrorResponse(t *testing.T) {
	rec := httptest.NewRecorder()

	Error(rec, http.StatusBadRequest, "INVALID_MPIN", "MPIN must be 6 numeric digits", []string{"too_short"})

	assert.Equal(t, http.StatusBadRequest, rec.Code)
	assert.Equal(t, "application/json; charset=utf-8", rec.Header().Get("Content-Type"))

	var res ResponseEnvelope
	err := json.Unmarshal(rec.Body.Bytes(), &res)
	assert.NoError(t, err)
	assert.False(t, res.Success)
	assert.Equal(t, http.StatusBadRequest, res.StatusCode)
	assert.NotNil(t, res.Error)
	assert.Equal(t, "INVALID_MPIN", res.Error.Code)
	assert.Equal(t, "MPIN must be 6 numeric digits", res.Error.Message)
}
