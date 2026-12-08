param(
    [Parameter(Mandatory=$true)]
    [string]$ServerInstance,
    [Parameter(Mandatory=$true)]
    [string]$Database,
    [Parameter(Mandatory=$true)]
    [string]$ScriptPath,
    [int]$TimeoutSeconds = 6
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$result = [ordered]@{
    ok = $true
    error = $null
    messages = New-Object System.Collections.Generic.List[string]
    resultSets = New-Object System.Collections.Generic.List[object]
    rowsAffected = 0
}

try {
    $sqlText = [System.IO.File]::ReadAllText($ScriptPath, [System.Text.Encoding]::UTF8)
    # Split batches on lines containing only GO (case-insensitive)
    $batches = [System.Text.RegularExpressions.Regex]::Split(
        $sqlText,
        '^\s*GO\s*(?:--.*)?$',
        [System.Text.RegularExpressions.RegexOptions]::Multiline -bor [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
    )

    $connStr = "Server=$ServerInstance;Database=$Database;Integrated Security=True;TrustServerCertificate=True;Connection Timeout=5;"
    $conn = New-Object System.Data.SqlClient.SqlConnection($connStr)

    $messagesList = $result.messages
    $handler = [System.Data.SqlClient.SqlInfoMessageEventHandler]{
        param($sender, $e)
        if ($e.Message) {
            foreach ($line in ($e.Message -split "`r?`n")) {
                if ($line.Trim().Length -gt 0) {
                    $messagesList.Add($line)
                }
            }
        }
    }
    $conn.add_InfoMessage($handler)
    $conn.FireInfoMessageEventOnUserErrors = $false
    $conn.Open()

    try {
        foreach ($batch in $batches) {
            $trimmed = $batch.Trim()
            if ($trimmed.Length -eq 0) { continue }

            $cmd = $conn.CreateCommand()
            $cmd.CommandText = $trimmed
            $cmd.CommandTimeout = $TimeoutSeconds

            $reader = $cmd.ExecuteReader()
            try {
                do {
                    if ($reader.FieldCount -gt 0) {
                        $cols = @()
                        for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                            $colName = $reader.GetName($i)
                            if ([string]::IsNullOrEmpty($colName)) { $colName = "(No column name)" }
                            $cols += $colName
                        }
                        $rows = New-Object System.Collections.Generic.List[object]
                        while ($reader.Read()) {
                            $row = @()
                            for ($i = 0; $i -lt $reader.FieldCount; $i++) {
                                if ($reader.IsDBNull($i)) {
                                    $row += $null
                                } else {
                                    $val = $reader.GetValue($i)
                                    if ($val -is [DateTime]) {
                                        $row += $val.ToString("yyyy-MM-dd")
                                    } elseif ($val -is [decimal] -or $val -is [double] -or $val -is [float]) {
                                        $row += [double]$val
                                    } elseif ($val -is [int] -or $val -is [long] -or $val -is [int16] -or $val -is [byte]) {
                                        $row += [long]$val
                                    } else {
                                        $row += $val.ToString()
                                    }
                                }
                            }
                            $rows.Add($row)
                        }
                        $result.resultSets.Add([ordered]@{
                            columns = $cols
                            rows = $rows
                        })
                    }
                    if ($reader.RecordsAffected -ge 0) {
                        $result.rowsAffected += $reader.RecordsAffected
                    }
                } while ($reader.NextResult())
            } finally {
                $reader.Close()
            }
        }
    } finally {
        $conn.Close()
        $conn.Dispose()
    }
} catch {
    $result.ok = $false
    $ex = $_.Exception
    while ($ex.InnerException -ne $null) {
        $ex = $ex.InnerException
    }
    $result.error = $ex.Message
}

$json = $result | ConvertTo-Json -Depth 10 -Compress
Write-Output $json
